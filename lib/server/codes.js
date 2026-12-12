// Sign-up codes are stored only as a hash.
import crypto from 'crypto'
export const hashCode = (uid, code) => crypto.createHash('sha256').update(uid + ':' + code).digest('hex')
