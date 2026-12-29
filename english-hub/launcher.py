"""Start one local server, wait for its APIs, and open the default browser."""
import argparse
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import webbrowser

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("HUB_DATA", ROOT / "data")).resolve()
PORT = int(os.environ.get("HUB_PORT", "8791"))
URL = f"http://127.0.0.1:{PORT}/"
LOG = DATA / "server.log"


def fetch(path, timeout=3):
    # Bypass system proxies even if the machine has a global proxy configured.
    conn = http.client.HTTPConnection("127.0.0.1", PORT, timeout=timeout)
    try:
        conn.request("GET", path)
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError(f"{path} 返回 HTTP {response.status}，请检查端口 {PORT} 和启动日志。")
        return json.loads(response.read())
    finally:
        conn.close()


def active():
    try:
        reply = fetch("/api/health")
    except ConnectionRefusedError:
        return None
    if not isinstance(reply, dict) or reply.get("app") != "english-hub":
        raise RuntimeError(f"本机 {PORT} 端口已被其他程序占用。")
    return reply


def ensure_server():
    running = active()
    if not running:
        DATA.mkdir(parents=True, exist_ok=True)
        with LOG.open("ab") as log:
            log.write(time.strftime("\n[%Y-%m-%d %H:%M:%S]\n").encode())
            log.flush()
            proc = subprocess.Popen(
                [sys.executable, "-X", "utf8", "-u", str(ROOT / "server.py"), "--managed"],
                cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        for _ in range(100):
            time.sleep(.2)
            # A second simultaneous click may have started the service first.
            running = active()
            if running:
                break
            if proc.poll() is not None:
                raise RuntimeError("服务启动失败，请查看日志。")
        if not running:
            raise RuntimeError("服务启动超时，请稍后重试。")
    if "cards" not in fetch("/api/state", 12) or not fetch("/api/info", 12).get("words"):
        raise RuntimeError("学习记录或词库未能加载。")
    print(f"逐分英语已就绪  {URL}  PID {running['pid']}")


def stop():
    running = active()
    if not running:
        print("逐分英语已停止。")
        return
    if not running.get("managed"):
        raise RuntimeError("请在手动启动的服务窗口内按 Ctrl+C。")
    pid = int(running["pid"])
    (DATA / f".stop-{pid}").touch()
    for _ in range(60):
        time.sleep(.25)
        try:
            if not active():
                print("逐分英语已停止。")
                return
        except ConnectionResetError:
            continue
    raise RuntimeError("服务仍在处理请求，稍后再试。")


def main():
    flags = argparse.ArgumentParser()
    flags.add_argument("--stop", action="store_true")
    flags.add_argument("--no-browser", action="store_true")
    args = flags.parse_args()
    if args.stop:
        stop()
        return
    ensure_server()
    if not args.no_browser and not webbrowser.open(URL, new=2):
        raise RuntimeError(f"浏览器没有自动打开，请访问 {URL}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"无法完成操作　{exc}\n日志位置　{LOG}", file=sys.stderr)
        sys.exit(1)
