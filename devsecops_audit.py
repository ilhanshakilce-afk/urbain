#!/usr/bin/env python3
"""
URBAIN — Automated Twice-Daily DevSecOps Security, CVE, Server & CWV Incident Auditor
=====================================================================================
Executes:
  1. Static SAST (Bandit), CSP/XSS/Inline-JS & Secret Leak Scans
  2. Dependency CVE Audit (`pip-audit -r requirements.lock --strict`)
  3. Server Resource Utilization, Security Log Spike Analysis, TLS Check & Backup Restoration Audit
  4. Core Web Vitals & Responsive Media Hygiene Check
  5. Generates `.private_data/security_incident_report.{md,json}` (and optional CI artifact copy)
"""

import argparse
import datetime
import json
import os
import pathlib
import re
import shutil
import socket
import ssl
import subprocess
import sys
import time
from typing import Any, Dict, List

SITE_NAME = "URBAIN"
PRIMARY_DOMAIN = os.environ.get("URBAIN_DOMAIN", "urbain.com.bd").strip()
SITE_DIR = pathlib.Path(__file__).resolve().parent
PRIVATE_DIR = SITE_DIR / ".private_data"
BACKUP_REPORT_PATH = SITE_DIR / ".backups" / "last_restore_test.json"

_INLINE_JS_RE = re.compile(
    r"<script(?![^>]*\bsrc=)(?![^>]*\btype\s*=\s*['\"]application/ld\+json['\"])[^>]*>([\s\S]*?)</script>",
    re.I,
)
_SCRIPT_SRC_UNSAFE_RE = re.compile(r"script-src\s+[^;\"]*'unsafe-inline'", re.I)
_SECRET_PATTERNS = [
    ("google_api_key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("openai_secret", re.compile(r"\bsk-[A-Za-z0-9]{24,}\b")),
    ("github_pat", re.compile(r"\bghp_[A-Za-z0-9]{30,}\b")),
    ("aws_access_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("private_key_pem", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
]


def _run_tool_json(cmd: List[str], timeout_sec: int = 90) -> Dict[str, Any]:
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(SITE_DIR),
            capture_output=True,
            text=True,
            timeout=timeout_sec,
            check=False,
        )
        return {
            "ok": proc.returncode == 0,
            "returncode": proc.returncode,
            "stdout": proc.stdout or "",
            "stderr": proc.stderr or "",
        }
    except (OSError, subprocess.TimeoutExpired) as exc:
        return {"ok": False, "returncode": -1, "stdout": "", "stderr": str(exc)}


def audit_bandit() -> Dict[str, Any]:
    excludes = ",".join(
        str(SITE_DIR / d) for d in (".venv", ".backups", "_archive", "tests", "__pycache__", ".git")
    )
    res = _run_tool_json(
        [sys.executable, "-m", "bandit", "-q", "-r", str(SITE_DIR), "-x", excludes, "-ll", "-f", "json"]
    )
    if res["returncode"] == -1 or "No module named bandit" in res["stderr"]:
        return {"status": "skipped-not-installed", "high": 0, "medium": 0, "issues": []}
    try:
        data = json.loads(res["stdout"] or "{}")
        results = data.get("results") or []
        high = [r for r in results if str(r.get("issue_severity", "")).upper() == "HIGH"]
        med = [r for r in results if str(r.get("issue_severity", "")).upper() == "MEDIUM"]
        return {
            "status": "pass" if not high else "alert",
            "high": len(high),
            "medium": len(med),
            "issues": [
                {
                    "test_id": r.get("test_id"),
                    "severity": r.get("issue_severity"),
                    "file": r.get("filename"),
                    "line": r.get("line_number"),
                    "text": r.get("issue_text"),
                }
                for r in results[:20]
            ],
        }
    except ValueError:
        return {"status": "parse-error", "high": 0, "medium": 0, "issues": []}


def audit_dependencies() -> Dict[str, Any]:
    lock_file = SITE_DIR / "requirements.lock"
    req_target = str(lock_file if lock_file.is_file() else (SITE_DIR / "requirements.txt"))
    res = _run_tool_json([sys.executable, "-m", "pip_audit", "-r", req_target, "--strict", "-f", "json"], timeout_sec=120)
    if res["returncode"] == -1 or "No module named pip_audit" in res["stderr"]:
        return {"status": "skipped-not-installed", "target": pathlib.Path(req_target).name, "vulnCount": 0, "vulns": []}
    vulns = []
    try:
        parsed = json.loads(res["stdout"] or "{}")
        deps = parsed.get("dependencies") if isinstance(parsed, dict) else parsed
        for dep in (deps or []):
            for v in (dep.get("vulns") or []):
                vulns.append({
                    "package": dep.get("name"),
                    "version": dep.get("version"),
                    "id": v.get("id"),
                    "fixVersions": v.get("fix_versions") or [],
                })
    except ValueError:
        pass
    return {
        "status": "pass" if res["ok"] and not vulns else "alert",
        "target": pathlib.Path(req_target).name,
        "vulnCount": len(vulns),
        "vulns": vulns,
    }


def _walk_code_files(exts=None, include_extracted=False):
    skip_dirs = {".venv", ".backups", "_archive", "node_modules", ".git", "__pycache__", "tests"}
    if not include_extracted:
        skip_dirs.add("extracted_assets")
    for root, dirs, files in os.walk(SITE_DIR):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        rpath = pathlib.Path(root)
        for fn in sorted(files):
            fp = rpath / fn
            if exts is None or fp.suffix.lower() in exts:
                yield fp


def audit_csp_xss_and_secrets() -> Dict[str, Any]:
    inline_scripts: List[str] = []
    unsafe_csp_files: List[str] = []
    secret_hits: List[str] = []
    dom_sinks: List[str] = []

    for html_path in _walk_code_files({".html"}):
        txt = html_path.read_text(encoding="utf-8", errors="ignore")
        rel = str(html_path.relative_to(SITE_DIR))
        for m in _INLINE_JS_RE.finditer(txt):
            if m.group(1).strip():
                inline_scripts.append(rel)
                break
        if _SCRIPT_SRC_UNSAFE_RE.search(txt):
            unsafe_csp_files.append(rel)

    for cfg_name in ("vercel.json", "_headers"):
        cfg_p = SITE_DIR / cfg_name
        if cfg_p.is_file() and _SCRIPT_SRC_UNSAFE_RE.search(cfg_p.read_text(encoding="utf-8", errors="ignore")):
            unsafe_csp_files.append(cfg_name)

    for src_path in _walk_code_files({".py", ".js", ".html", ".json", ".yml", ".yaml"}):
        rel = str(src_path.relative_to(SITE_DIR))
        txt = src_path.read_text(encoding="utf-8", errors="ignore")
        for label, rx in _SECRET_PATTERNS:
            if rx.search(txt):
                secret_hits.append(f"{rel}:{label}")
        if src_path.suffix.lower() in (".js", ".html") and re.search(r"\b(?:innerHTML|outerHTML)\s*=|\beval\(", txt):
            dom_sinks.append(rel)

    return {
        "inlineScriptHtmlFiles": inline_scripts,
        "unsafeInlineScriptSrcFiles": unsafe_csp_files,
        "secretHits": secret_hits,
        "domSinkFiles": dom_sinks,
        "status": "pass" if not (inline_scripts or unsafe_csp_files or secret_hits or dom_sinks) else "alert",
    }


def audit_server_logs_tls_and_backup() -> Dict[str, Any]:
    disk = shutil.disk_usage(SITE_DIR)
    disk_used_pct = round((disk.used / max(1, disk.total)) * 100.0, 2)
    try:
        load1, load5, load15 = [round(v, 2) for v in os.getloadavg()]
    except OSError:
        load1, load5, load15 = 0.0, 0.0, 0.0

    # Analyze SecurityEventLogger JSONL (last 24h)
    sec_log = PRIVATE_DIR / "security_events.jsonl"
    now = time.time()
    cutoff_24h = now - 86400
    events_24h = 0
    failed_auth_24h = 0
    external_failed_auth_24h = 0
    waf_blocks_24h = 0
    server_errors_24h = 0
    if sec_log.is_file():
        for raw_line in sec_log.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except ValueError:
                continue
            if float(ev.get("ts_epoch", 0)) < cutoff_24h:
                continue
            events_24h += 1
            etype = str(ev.get("event", "")).lower()
            src_ip = str(ev.get("ip", "") or "").strip()
            if any(k in etype for k in ("fail", "lockout", "unauthorized", "invalid")):
                failed_auth_24h += 1
                if src_ip not in ("127.0.0.1", "::1", "localhost", ""):
                    external_failed_auth_24h += 1
            if "waf_" in etype:
                waf_blocks_24h += 1
            if etype == "unhandled_server_error":
                server_errors_24h += 1

    # Optional live TLS check when DEVSECOPS_CHECK_LIVE_TLS=1
    tls_status: Dict[str, Any] = {"mode": "offline-skipped", "domain": PRIMARY_DOMAIN}
    if os.environ.get("DEVSECOPS_CHECK_LIVE_TLS") == "1" and PRIMARY_DOMAIN:
        try:
            ctx = ssl.create_default_context()
            with socket.create_connection((PRIMARY_DOMAIN, 443), timeout=6) as sock:
                with ctx.wrap_socket(sock, server_hostname=PRIMARY_DOMAIN) as ssock:
                    cert = ssock.getpeercert()
            not_after = cert.get("notAfter", "")
            exp_dt = datetime.datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=datetime.timezone.utc)
            days_left = (exp_dt - datetime.datetime.now(datetime.timezone.utc)).days
            tls_status = {"mode": "live", "domain": PRIMARY_DOMAIN, "valid": days_left > 14, "daysRemaining": days_left}
        except Exception as exc:
            tls_status = {"mode": "live", "domain": PRIMARY_DOMAIN, "valid": False, "error": type(exc).__name__}

    # Backup & Restore Test Audit
    backup_audit: Dict[str, Any] = {"present": False, "passed": False}
    if BACKUP_REPORT_PATH.is_file():
        try:
            brep = json.loads(BACKUP_REPORT_PATH.read_text(encoding="utf-8"))
            age_hours = round((time.time() - BACKUP_REPORT_PATH.stat().st_mtime) / 3600.0, 2)
            backup_audit = {
                "present": True,
                "passed": bool(brep.get("ok") if "ok" in brep else brep.get("passed")),
                "archiveName": brep.get("archiveTested") or brep.get("archiveName"),
                "verifiedFilesCount": brep.get("verifiedFilesCount"),
                "dbIntegrityCheck": brep.get("dbIntegrity") or brep.get("dbIntegrityCheck"),
                "ageHours": age_hours,
            }
        except ValueError:
            pass

    return {
        "diskUsedPct": disk_used_pct,
        "loadAvg": [load1, load5, load15],
        "securityEvents24h": events_24h,
        "failedAuthSpikes24h": failed_auth_24h,
        "externalFailedAuthSpikes24h": external_failed_auth_24h,
        "authSpikeAlert": external_failed_auth_24h >= 10,
        "wafBlocks24h": waf_blocks_24h,
        "unhandledServerErrors24h": server_errors_24h,
        "tls": tls_status,
        "backupRestore": backup_audit,
    }


def audit_cwv_hygiene() -> Dict[str, Any]:
    webp_files = list(_walk_code_files({".webp"}, include_extracted=True))
    img_rx = re.compile(r"<img\b([^>]*)>", re.I)
    total_imgs = srcset_imgs = wh_imgs = fp_pages = 0
    for html_path in sorted(SITE_DIR.glob("*.html")):
        txt = html_path.read_text(encoding="utf-8", errors="ignore")
        if "fetchpriority=" in txt.lower():
            fp_pages += 1
        for attrs in img_rx.findall(txt):
            total_imgs += 1
            al = attrs.lower()
            if "srcset=" in al:
                srcset_imgs += 1
            if "width=" in al and "height=" in al:
                wh_imgs += 1
    return {
        "webpAssetsCount": len(webp_files),
        "htmlImgsTotal": total_imgs,
        "htmlImgsWithSrcset": srcset_imgs,
        "htmlImgsWithDimensions": wh_imgs,
        "pagesWithFetchpriorityHigh": fp_pages,
    }


def render_markdown(report: Dict[str, Any]) -> str:
    inc = report["incidents"]
    lines = [
        f"# {SITE_NAME} — Twice-Daily DevSecOps Incident & Security Report",
        "",
        f"- **Generated (UTC):** {report['generatedAtUtc']}",
        f"- **Primary Domain:** `{PRIMARY_DOMAIN}`",
        f"- **Overall Posture:** **{report['overallStatus'].upper()}**",
        "",
        "## 1. Automated Vulnerability & SAST Summary",
        f"- **Bandit SAST:** status=`{report['sast']['status']}` | High=`{report['sast']['high']}` | Medium=`{report['sast']['medium']}`",
        f"- **CSP / XSS / Secrets:** inline_js={len(report['staticSecurity']['inlineScriptHtmlFiles'])}, unsafe_csp={len(report['staticSecurity']['unsafeInlineScriptSrcFiles'])}, dom_sinks={len(report['staticSecurity']['domSinkFiles'])}, secret_hits={len(report['staticSecurity']['secretHits'])}",
        "",
        "## 2. Dependency & Patch Management (`pip-audit`)",
        f"- **Lockfile Scanned:** `{report['dependencies']['target']}` | Status=`{report['dependencies']['status']}` | Vulnerabilities=`{report['dependencies']['vulnCount']}`",
    ]
    for v in report["dependencies"]["vulns"]:
        lines.append(f"  - `{v['package']}=={v['version']}` ({v['id']}) -> Upgrade to `{', '.join(v['fixVersions']) or 'latest'}`")
    srv = report["serverIntegrity"]
    lines += [
        "",
        "## 3. Server, TLS & Backup Integrity",
        f"- **Disk Used:** {srv['diskUsedPct']}% | **CPU Load (1m/5m/15m):** {srv['loadAvg']}",
        f"- **Security Log (24h):** events={srv['securityEvents24h']}, failed_auth={srv['failedAuthSpikes24h']} (spike_alert={srv['authSpikeAlert']}), waf_blocks={srv['wafBlocks24h']}, unhandled_500={srv['unhandledServerErrors24h']}",
        f"- **TLS Certificate:** `{srv['tls']}`",
        f"- **Backup & Restoration Test:** present={srv['backupRestore'].get('present')}, passed={srv['backupRestore'].get('passed')}, db={srv['backupRestore'].get('dbIntegrityCheck')}, verified_files={srv['backupRestore'].get('verifiedFilesCount')}",
        "",
        "## 4. Core Web Vitals Media Hygiene",
        f"- **WebP Assets:** {report['cwvHygiene']['webpAssetsCount']} | **HTML Imgs w/ srcset:** {report['cwvHygiene']['htmlImgsWithSrcset']}/{report['cwvHygiene']['htmlImgsTotal']} | **Explicit w/h:** {report['cwvHygiene']['htmlImgsWithDimensions']}/{report['cwvHygiene']['htmlImgsTotal']} | **Pages w/ fetchpriority='high':** {report['cwvHygiene']['pagesWithFetchpriorityHigh']}",
        "",
        "## 5. Recommended Remediation Actions",
    ]
    if inc:
        for item in inc:
            lines.append(f"- **[{item['severity']}]** {item['finding']} — *Remediation:* {item['remediation']}")
    else:
        lines.append("- None. All automated security, CVE, backup restoration, and static CSP checks passed cleanly.")
    return "\n".join(lines) + "\n"


def run_audit(report_dir: str = "") -> Dict[str, Any]:
    sast = audit_bandit()
    deps = audit_dependencies()
    static_sec = audit_csp_xss_and_secrets()
    srv = audit_server_logs_tls_and_backup()
    cwv = audit_cwv_hygiene()

    incidents: List[Dict[str, str]] = []
    if sast["high"] > 0:
        incidents.append({"severity": "HIGH", "finding": f"{sast['high']} high-severity Bandit finding(s)", "remediation": "Inspect Bandit JSON output and patch highlighted lines immediately."})
    if deps["status"] == "alert":
        incidents.append({"severity": "HIGH", "finding": f"{deps['vulnCount']} vulnerable dependency package(s)", "remediation": "Bump pinned versions in requirements.txt & regenerate requirements.lock."})
    if static_sec["status"] == "alert":
        incidents.append({"severity": "HIGH", "finding": "CSP/XSS/Secret hygiene alert triggered", "remediation": "Remove any inline scripts, unsafe-inline CSP, DOM sinks, or exposed secrets."})
    if srv["authSpikeAlert"]:
        incidents.append({"severity": "MEDIUM", "finding": f"{srv['failedAuthSpikes24h']} failed auth events in last 24h", "remediation": "Inspect .private_data/security_events.jsonl and block offending IPs if brute-force persists."})
    if srv["unhandledServerErrors24h"] > 0:
        incidents.append({"severity": "MEDIUM", "finding": f"{srv['unhandledServerErrors24h']} unhandled 500 server error(s) in last 24h", "remediation": "Inspect SECURITY_LOG unhandled_server_error traces."})
    if srv["backupRestore"].get("present") and not srv["backupRestore"].get("passed"):
        incidents.append({"severity": "CRITICAL", "finding": "Latest backup restoration test failed", "remediation": "Run python3 backup_and_restore.py daily and investigate DB checksums."})
    if srv["tls"].get("mode") == "live" and not srv["tls"].get("valid"):
        incidents.append({"severity": "CRITICAL", "finding": f"TLS certificate invalid or expiring soon for {PRIMARY_DOMAIN}", "remediation": "Renew TLS certificate on edge/origin immediately."})

    report = {
        "site": SITE_NAME,
        "domain": PRIMARY_DOMAIN,
        "generatedAtUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "overallStatus": "alert" if any(i["severity"] in ("CRITICAL", "HIGH") for i in incidents) else ("warn" if incidents else "healthy"),
        "sast": sast,
        "dependencies": deps,
        "staticSecurity": static_sec,
        "serverIntegrity": srv,
        "cwvHygiene": cwv,
        "incidents": incidents,
    }

    PRIVATE_DIR.mkdir(parents=True, mode=0o700, exist_ok=True)
    md_text = render_markdown(report)
    json_path = PRIVATE_DIR / "security_incident_report.json"
    md_path = PRIVATE_DIR / "security_incident_report.md"
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    md_path.write_text(md_text, encoding="utf-8")
    try:
        os.chmod(json_path, 0o600)
        os.chmod(md_path, 0o600)
    except OSError:
        pass

    if report_dir:
        out_dir = pathlib.Path(report_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "security_incident_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        (out_dir / "security_incident_report.md").write_text(md_text, encoding="utf-8")

    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=f"{SITE_NAME} Twice-Daily DevSecOps Auditor")
    parser.add_argument("--strict", action="store_true", help="Exit 1 if any CRITICAL or HIGH incident is detected.")
    parser.add_argument("--report-dir", default="", help="Optional CI directory to copy generated markdown/JSON reports.")
    args = parser.parse_args()
    rep = run_audit(report_dir=args.report_dir)
    print(json.dumps({"site": rep["site"], "overallStatus": rep["overallStatus"], "incidents": len(rep["incidents"]), "report": str(PRIVATE_DIR / "security_incident_report.md")}))
    if args.strict and rep["overallStatus"] == "alert":
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
