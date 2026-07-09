"""RFC 6238 TOTP unit tests (pure, no DB)."""

from app.core import totp


def test_secret_is_base32_and_long_enough() -> None:
    secret = totp.generate_secret()
    assert len(secret) >= 26
    assert all(c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567" for c in secret)


def test_code_verifies_in_current_window() -> None:
    secret = totp.generate_secret()
    at = 1_700_000_000.0
    code = totp.current_code(secret, at=at)
    assert len(code) == 6
    assert totp.verify_code(secret, code, at=at)


def test_code_verifies_with_one_window_drift() -> None:
    secret = totp.generate_secret()
    at = 1_700_000_000.0
    code = totp.current_code(secret, at=at)
    assert totp.verify_code(secret, code, at=at + 30)  # next window still OK
    assert not totp.verify_code(secret, code, at=at + 120)  # too far


def test_wrong_code_rejected() -> None:
    secret = totp.generate_secret()
    assert (
        not totp.verify_code(secret, "000000", at=1_700_000_000.0)
        or totp.current_code(secret, at=1_700_000_000.0) == "000000"
    )


def test_rfc6238_sha1_vector() -> None:
    # RFC 6238 Appendix B (SHA-1, secret "12345678901234567890", T=59 → 94287082,
    # 8 digits; our 6-digit code is the last 6).
    import base64

    secret = base64.b32encode(b"12345678901234567890").decode()
    assert totp.current_code(secret, at=59) == "94287082"[-6:]
