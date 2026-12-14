# Vérification INDÉPENDANTE (Python + bibliothèque « cryptography ») du chiffrement RFC 8291 et du jeton VAPID RFC 8292.
import json, sys, base64, hmac, hashlib
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
d64 = lambda s: base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))
c = json.load(open(sys.argv[1]))
body = d64(c["corps"]); auth = d64(c["auth"]); ua_pub = d64(c["p256dh"])
salt, rs, idlen = body[:16], int.from_bytes(body[16:20], "big"), body[20]
as_pub = body[21:21 + idlen]; ct = body[21 + idlen:]
assert rs == 4096 and idlen == 65 and as_pub[0] == 4, "en-tête aes128gcm incorrect"
ua_priv = ec.derive_private_key(int.from_bytes(d64(c["ua_d"]), "big"), ec.SECP256R1())
assert ua_priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint) == ua_pub
shared = ua_priv.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), as_pub))
H = lambda k, m: hmac.new(k, m, hashlib.sha256).digest()
ikm = H(H(auth, shared), b"WebPush: info\x00" + ua_pub + as_pub + b"\x01")
prk = H(salt, ikm)
cek = H(prk, b"Content-Encoding: aes128gcm\x00\x01")[:16]
nonce = H(prk, b"Content-Encoding: nonce\x00\x01")[:12]
pt = AESGCM(cek).decrypt(nonce, ct, None)
assert pt[-1] == 2 and pt[:-1].decode() == c["message"], "message déchiffré différent"
print("OK — le message chiffré se déchiffre à l'identique (RFC 8291, implémentation indépendante)")
h, p, s = c["jwt"].split(".")
assert json.loads(d64(h)) == {"typ": "JWT", "alg": "ES256"}
claims = json.loads(d64(p))
assert claims["aud"] == "https://fcm.googleapis.com" and claims["sub"] == "mailto:contact@shoptavitrine.fr" and claims["exp"] == 1765000000 + 43200
sig = d64(s); assert len(sig) == 64
pub = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), d64(c["vapid_pub"]))
pub.verify(encode_dss_signature(int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big")), (h + "." + p).encode(), ec.ECDSA(hashes.SHA256()))
print("OK — jeton VAPID valide : signature ES256 vérifiée, audience, expiration et contact corrects (RFC 8292)")
