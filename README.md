# CS 463 Question Bank: encrypted copy

## Open the question bank

**[johnlyon-groundfloorindustries.github.io/CS463](https://johnlyon-groundfloorindustries.github.io/CS463/)**

Enter the passphrase and the question bank opens in your browser. It works on phone and desktop.
Quiz progress is saved separately in each browser you use.

## About this repo

`index.html` is the question bank locked with a passphrase. It is the only file that has to be
hosted. GitHub Pages serves it from the `main` branch, so a push to `main` updates the live page
within a minute or two.

## What each file is

| File | What it is | Safe to publish? |
|---|---|---|
| `index.html` | The locked page: a passphrase box plus the scrambled question bank | Yes |
| `encrypt.mjs` | The script that builds `index.html` | Yes, the passphrase is not in it |
| `unlock-template.html` | The lock screen that `encrypt.mjs` fills in | Yes |
| `.gitignore` | Blocks the readable original from being committed by accident | Yes |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are | Yes |
| `CS463_Question_Bank.html` | The readable original. Lives only on your computer, in the CS 463 folder | No. Never commit it here |

## How the lock works

1. **Salt.** `encrypt.mjs` makes 16 random bytes called a salt. The salt is not secret. Its job is
   to make the key for this file different from the key for any other file, even with the same
   passphrase, so an attacker cannot reuse guessing work done somewhere else.
2. **Passphrase to key (PBKDF2).** A passphrase is text, and the cipher needs a 256-bit key
   (256 ones and zeros). PBKDF2 turns one into the other by running the SHA-256 hash 600,000 times
   over the passphrase and the salt. The repetition is deliberate: one unlock takes you about a
   second, and every wrong guess costs an attacker the same amount of work.
3. **Scramble (AES-256-GCM).** AES uses the key to turn the page into bytes that look random. The
   GCM part adds a 16-byte tag, which works like a tamper seal. With the wrong key, or if even one
   byte of the file was changed, the seal does not match and decryption stops with an error. That
   error is how the lock screen knows to say "Wrong passphrase."
4. **Unlock.** `index.html` carries the salt, a second random value called the IV (AES-GCM needs a
   fresh one for every encryption), the iteration count and the scrambled bytes. Your browser
   repeats step 2 with what you type, undoes step 3, and swaps the lock screen for the real page.
   Nothing is sent anywhere, and the passphrase is never stored in any file here.

## Rebuild after the question bank changes

    node encrypt.mjs "<path to>/CS463_Question_Bank.html" index.html

It asks for the passphrase, encrypts, then decrypts its own output and compares it with the
original byte for byte before writing the file. Needs Node 18 or newer and nothing else.

Then commit and push the new `index.html`. The live page updates within a minute or two.

## Limits

- The passphrase is the whole lock. Anyone who can download `index.html` can try guesses on their
  own computer for as long as they like, so a longer, less guessable passphrase is stronger.
- If you forget the passphrase there is no recovery. Rebuild from the original with a new one.
- Changing the passphrase does not re-lock old copies. Git history keeps earlier versions of
  `index.html`, and each one still opens with the passphrase it was built with.
- Progress (quiz answers, retry list) is saved in the browser you use, per device.
