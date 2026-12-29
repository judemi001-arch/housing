const readline = require('node:readline');
const { hashPassword } = require('../api/_lib/security');

async function main() {
  const password = process.env.ADMIN_PASSWORD || await new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question('Administrator password: ', answer => { rl.close(); resolve(answer); });
  });
  if (!password || password.length < 12 || password.length > 200) {
    throw new Error('Use a password between 12 and 200 characters.');
  }
  const hash = await hashPassword(password);
  console.log('\nSet this value as ADMIN_PASSWORD_HASH in your hosting environment:');
  console.log(hash);
  console.log('\nThe password itself is not stored or printed.');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
