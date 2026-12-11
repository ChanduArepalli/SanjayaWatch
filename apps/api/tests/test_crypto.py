import secrets

import pytest

from sanjayawatch.core.crypto import SecretBox


def test_secret_round_trips_and_is_not_stored_in_clear() -> None:
    box = SecretBox(secrets.token_bytes(32))

    blob = box.encrypt("s3cret-value", context=b"record-1")

    assert b"s3cret-value" not in blob
    assert box.decrypt(blob, context=b"record-1") == "s3cret-value"


def test_same_secret_encrypts_differently_each_time() -> None:
    box = SecretBox(secrets.token_bytes(32))

    assert box.encrypt("same", context=b"r") != box.encrypt("same", context=b"r")


def test_secret_moved_to_another_record_does_not_decrypt() -> None:
    box = SecretBox(secrets.token_bytes(32))
    blob = box.encrypt("s3cret-value", context=b"record-1")

    with pytest.raises(ValueError, match="cannot be decrypted"):
        box.decrypt(blob, context=b"record-2")


def test_secret_does_not_decrypt_with_another_master_key() -> None:
    blob = SecretBox(secrets.token_bytes(32)).encrypt("s3cret-value", context=b"r")

    with pytest.raises(ValueError, match="cannot be decrypted"):
        SecretBox(secrets.token_bytes(32)).decrypt(blob, context=b"r")


def test_master_key_must_be_32_bytes() -> None:
    with pytest.raises(ValueError, match="32 bytes"):
        SecretBox(b"too-short")
