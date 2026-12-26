# Smriti (SarvamAI)

## Git and GitHub

- This is a personal project. Its only home is the owner's personal GitHub: `Vaibhav5771/SarvamAI`. Never push it to a work account or organization.
- That repository is public. Never commit secrets, and check what a push contains first.
- This computer is signed in to more than one GitHub account, and the active one may not be `Vaibhav5771`. Leave the active account
  alone and push as the personal one:

  ```bash
  git -c credential.helper= -c credential.helper='!f(){ echo username=Vaibhav5771; echo "password=$(gh auth token --user Vaibhav5771)"; }; f' push
  ```

- Commits here use the personal identity, set for this repository only. In a fresh clone, set it again before committing:

  ```bash
  git config user.name Vaibhav5771
  git config user.email 91001974+Vaibhav5771@users.noreply.github.com
  ```

- Commit or push only when the owner asks.

## The 3D library

Read `web/features/library3d/README.md` before touching any scene. Work happens on the branch `library-3d-scenes`.
