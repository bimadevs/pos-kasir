# socket2 0.6.5

Source package from crates.io. On the Windows 7 target, retry socket creation when Winsock rejects `WSA_FLAG_NO_HANDLE_INHERIT` with `WSAEPROTOTYPE` or `WSAEINVAL`. Clear handle inheritance with `SetHandleInformation` before returning the socket. This matches Rust's Windows standard library fallback.
