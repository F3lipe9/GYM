// Usage: npm run hash -- "your password"
// Prints the bcrypt hash to put in the PASSWORD_HASH environment variable.
import bcrypt from 'bcryptjs'

const password = process.argv[2]
if (!password) {
  console.error('Usage: npm run hash -- "your password"')
  process.exit(1)
}

console.log(bcrypt.hashSync(password, 12))
