"""Envelope encryption for connection secrets (AES-256-GCM).

Each secret gets its own random data key. The data key is wrapped by the master key from
SANJAYAWATCH_SECRETS_MASTER_KEY. `context` binds a ciphertext to the record it belongs to, so a
ciphertext copied onto another record does not decrypt.

Blob layout: version (1) | key nonce (12) | wrapped data key (48) | data nonce (12) | ciphertext.
"""

import base64
import binascii
import secrets
from http import HTTPStatus

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from sanjayawatch.core.errors import AppError
from sanjayawatch.core.settings import get_settings

_VERSION = b"\x01"
_NONCE = 12
_WRAPPED_KEY = 32 + 16
_HEADER = 1 + _NONCE + _WRAPPED_KEY + _NONCE


class SecretBox:
    def __init__(self, master_key: bytes) -> None:
        if len(master_key) != 32:
            raise ValueError("master key must be 32 bytes")
        self._master = AESGCM(master_key)

    def encrypt(self, plaintext: str, *, context: bytes) -> bytes:
        data_key = AESGCM.generate_key(bit_length=256)
        key_nonce = secrets.token_bytes(_NONCE)
        data_nonce = secrets.token_bytes(_NONCE)
        wrapped = self._master.encrypt(key_nonce, data_key, context)
        ciphertext = AESGCM(data_key).encrypt(data_nonce, plaintext.encode(), context)
        return _VERSION + key_nonce + wrapped + data_nonce + ciphertext

    def decrypt(self, blob: bytes, *, context: bytes) -> str:
        if len(blob) < _HEADER + 16 or blob[:1] != _VERSION:
            raise ValueError("unrecognised secret format")
        key_nonce = blob[1 : 1 + _NONCE]
        wrapped = blob[1 + _NONCE : 1 + _NONCE + _WRAPPED_KEY]
        data_nonce = blob[1 + _NONCE + _WRAPPED_KEY : _HEADER]
        try:
            data_key = self._master.decrypt(key_nonce, wrapped, context)
            return AESGCM(data_key).decrypt(data_nonce, blob[_HEADER:], context).decode()
        except InvalidTag as exc:
            raise ValueError("secret cannot be decrypted with the current master key") from exc


def get_secret_box() -> SecretBox:
    configured = get_settings().secrets_master_key
    if configured is None:
        raise AppError(
            status=HTTPStatus.SERVICE_UNAVAILABLE,
            code="settings.master_key_missing",
            title="Secrets master key is not configured",
            detail="Set SANJAYAWATCH_SECRETS_MASTER_KEY to 32 random bytes, base64-encoded.",
        )
    try:
        key = base64.b64decode(configured.get_secret_value(), altchars=b"-_", validate=True)
        return SecretBox(key)
    except (binascii.Error, ValueError) as exc:
        raise AppError(
            status=HTTPStatus.SERVICE_UNAVAILABLE,
            code="settings.master_key_invalid",
            title="Secrets master key is not valid",
            detail="SANJAYAWATCH_SECRETS_MASTER_KEY must be 32 bytes, base64-encoded.",
        ) from exc
