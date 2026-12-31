"""Makes the Android signing key from one long secret text, the same key every time.

Android installs an update only when it is signed with the same key and certificate as the app that is
there. With the secret PHONE_SIGNING_SEED set in the repository, every build gets that key, and no key
file has to be made, kept or uploaded by anyone. Usage: key.py <file.p12>, with the secret and
PHONE_KEYSTORE_PASSWORD in the environment.
"""
import datetime, hashlib, os, sys
from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import BestAvailableEncryption, pkcs12

ORDER = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
UTC = datetime.timezone.utc


def certificate(seed: str):
    # Slow on purpose, so a guessable secret is at least costly to guess.
    raw = hashlib.scrypt(seed.encode(), salt=b"material-radicle phone signing 1", n=2**17, r=8, p=1, maxmem=2**28, dklen=48)
    key = ec.derive_private_key(int.from_bytes(raw, "big") % (ORDER - 1) + 1, ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "Material Radicle phone app")])
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1)
            .not_valid_before(datetime.datetime(2026, 1, 1, tzinfo=UTC)).not_valid_after(datetime.datetime(2076, 1, 1, tzinfo=UTC))
            .sign(key, hashes.SHA256(), ecdsa_deterministic=True))
    return key, cert


if __name__ == "__main__":
    seed = os.environ["PHONE_SIGNING_SEED"].strip()
    if len(seed) < 24:
        sys.exit("PHONE_SIGNING_SEED is too short. Use at least 24 random characters.")
    key, cert = certificate(seed)
    with open(sys.argv[1], "wb") as f:
        f.write(pkcs12.serialize_key_and_certificates(b"phone", key, cert, None, BestAvailableEncryption(os.environ["PHONE_KEYSTORE_PASSWORD"].encode())))
    print("Signing certificate, SHA-256:", cert.fingerprint(hashes.SHA256()).hex())
