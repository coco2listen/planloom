import argparse
from contextlib import contextmanager, suppress
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen


RESTART = "/api/settings/runtime/restart"


class SourceService:
    def __init__(self, home, java, jar, argfile):
        self.home = home
        self.home.mkdir()
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        self.origin = f"http://127.0.0.1:{port}"
        (home / "config.json").write_text(json.dumps({"port": port}))
        self.archive = home / ("@app.jar" if argfile else "app.jar")
        shutil.copyfile(jar, self.archive)
        options = ["--enable-native-access=ALL-UNNAMED", f"-Duser.home={home}"]
        if argfile:
            self.argfile = home / "launcher.args"
            self.argfile.write_text(f'{options[0]}\n"{options[1]}"\n--disable-@files\n')
            options = ["@" + self.argfile.name]
        self.command = [str(java), *options, "-jar", self.archive.name,
                        f"--PLANLOOM_HOME={home}", f"--server.port={port}",
                        f"--spring.datasource.url=jdbc:sqlite:{home / 'Planloom' / 'planloom.db'}",
                        "@application-literal"]

    def request(self, path, method="GET", body=None, **headers):
        request_headers = {"Sec-Fetch-Site": "same-origin", "Origin": self.origin, **headers}
        payload = None
        if body is not None:
            request_headers["Content-Type"] = "application/json"
            payload = json.dumps(body).encode()
        request = Request(self.origin + path, data=payload, headers=request_headers, method=method)
        try:
            with urlopen(request, timeout=3) as response:
                return response.status, json.load(response), response.headers
        except HTTPError as response:
            with response:
                return response.code, json.load(response), response.headers

    def health(self):
        return self.request("/api/health")[1]["data"]

    def wait_for_health(self, matches):
        deadline = time.monotonic() + 45
        while time.monotonic() < deadline:
            try:
                health = self.health()
                if health["service"] == "planloom" and health["status"] == "UP" and matches(health["pid"]):
                    return health
            except OSError:
                pass
            time.sleep(0.1)
        raise AssertionError("未在原端口观测到预期服务进程")

    def csrf(self):
        cookie = self.request("/api/health")[2]["Set-Cookie"].split(";")[0]
        return {"Cookie": cookie, "X-XSRF-TOKEN": cookie.split("=", 1)[1]}

    @contextmanager
    def run(self):
        log_path = self.home / "process.log"
        with log_path.open("w") as log:
            child = subprocess.Popen(self.command, cwd=self.home, start_new_session=True,
                                     stdout=log, stderr=subprocess.STDOUT)
            try:
                self.wait_for_health(lambda pid: pid == child.pid)
                yield child
            except Exception:
                for path in (log_path, self.home / "logs/restart.log"):
                    if path.is_file():
                        print(path.read_text()[-5000:])
                raise
            finally:
                with suppress(ProcessLookupError):
                    os.killpg(child.pid, signal.SIGTERM)
                try:
                    child.wait(timeout=10)
                finally:
                    with suppress(ProcessLookupError):
                        os.killpg(child.pid, signal.SIGKILL)
                    child.wait(timeout=5)

    def reject_restart(self, pid, expected_status, expected_code, **headers):
        assert_problem(self.request(RESTART, method="POST", **headers), expected_status, expected_code)
        assert self.health()["pid"] == pid

    def restart(self, child, **request_headers):
        status, payload, headers = self.request(RESTART, method="POST", **self.csrf(), **request_headers)
        assert (status, headers.get_content_type(), payload["code"], payload["data"]) == (
            200, "application/json", "SUCCESS", None), payload
        assert child.wait(timeout=45) == 0
        after = self.wait_for_health(lambda pid: pid != child.pid)
        assert os.getpgid(after["pid"]) == child.pid
        runtime = self.request("/api/settings/runtime")[1]["data"]
        assert (runtime["pid"], runtime["processKind"], runtime["launchMode"]) == (
            after["pid"], "UNMANAGED", "MANUAL"), runtime


def assert_problem(response, expected_status, expected_code):
    status, payload, headers = response
    assert (status, headers.get_content_type(), payload["code"]) == (
        expected_status, "application/problem+json", expected_code), payload


def verify_plain_launch(service):
    with service.run() as child:
        security = service.csrf()
        token = (service.home / "mcp-token").read_text().strip()
        service.reject_restart(child.pid, 403, "REQUEST_REJECTED")
        service.reject_restart(child.pid, 403, "CHANNEL_FORBIDDEN", Authorization=f"Bearer {token}")
        with (service.home / "logs").open("x"):
            pass
        try:
            service.reject_restart(child.pid, 500, "SERVICE_RESTART_FAILED", **security)
        finally:
            (service.home / "logs").unlink()

        saved = service.archive.rename(service.archive.with_suffix(".saved.jar"))
        try:
            service.archive.mkdir()
            try:
                service.reject_restart(child.pid, 500, "SERVICE_RESTART_FAILED", **security)
            finally:
                service.archive.rmdir()
            service.archive.write_text("invalid jar")
            try:
                service.reject_restart(child.pid, 500, "SERVICE_RESTART_FAILED", **security)
            finally:
                service.archive.unlink()
        finally:
            saved.rename(service.archive)

        launch_mode = "/api/settings/runtime/launch-mode"
        response = service.request(launch_mode, method="PUT", body={"mode": "MANUAL", "expectedMode": "LOGIN"},
                                   **security)
        assert (response[0], response[1]["data"]["launchMode"]) == (200, "MANUAL"), response
        assert_problem(service.request(launch_mode, method="PUT", body={"mode": "LOGIN", "expectedMode": "MANUAL"},
                                       **security), 500, "LAUNCH_MODE_UPDATE_FAILED")
        assert service.health()["pid"] == child.pid

        workspace_path = "/api/settings/planning-space"
        original = service.request(workspace_path)[1]["data"]["location"]["path"]
        retained = Path(original) / "keep.txt"
        retained.write_text("用户文件")
        destination = service.home / "new workspace"
        status, payload, _ = service.request(workspace_path + "/relocation", method="POST", body={
            "mode": "NEW", "directory": str(destination), "deleteOldDirectory": False
        }, **security)
        assert status == 200, payload
        pending = payload["data"]["pendingRelocation"]
        assert pending["mode"] == "NEW" and not destination.exists(), pending
        service.restart(child, **{"X-Planloom-Relocation-Id": pending["id"]})
        workspace = service.request(workspace_path)[1]["data"]
        assert workspace["location"]["path"] == str(destination) and workspace.get("pendingRelocation") is None, workspace
        assert retained.read_text() == "用户文件"


def verify_argfile_launch(service):
    with service.run() as child:
        saved = service.argfile.rename(service.argfile.with_suffix(".saved"))
        try:
            service.reject_restart(child.pid, 500, "SERVICE_RESTART_FAILED", **service.csrf())
        finally:
            saved.rename(service.argfile)
        service.restart(child)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("java", type=Path)
    parser.add_argument("jar", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="planloom-source-restart-") as directory:
        root = Path(directory).resolve()
        verify_plain_launch(SourceService(root / "plain launch", args.java.resolve(), args.jar.resolve(), False))
        verify_argfile_launch(SourceService(root / "argfile launch", args.java.resolve(), args.jar.resolve(), True))
    print("源码启动、重启交接、参数文件和拒绝路径验证通过。")
