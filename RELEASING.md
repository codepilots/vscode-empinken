# Releasing Empinken

Releases are published as [GitHub releases](https://github.com/codepilots/vscode-empinken/releases), each tagged `v<version>` with an installable `empinken-<version>.vsix` attached. Empinken is not published to the VS Code Marketplace.

## Prerequisites

- Node.js and npm, with dependencies installed (`npm install`).
- The [GitHub CLI](https://cli.github.com/), signed in with permission to create releases in `codepilots/vscode-empinken` (`gh auth login`).
- VS Code with the Jupyter extension, for the integration tests.

## Steps

1. **Start from an up-to-date `main`:**

   ```sh
   git switch main
   git pull
   ```

2. **Choose the new version** using [semantic versioning](https://semver.org/):
   - `patch` (0.1.0 → 0.1.1) for bug fixes;
   - `minor` (0.1.0 → 0.2.0) for new features;
   - `major` (0.1.0 → 1.0.0) for incompatible changes, such as changing how tags are stored.

3. **Update the version** in `package.json` and `package-lock.json`:

   ```sh
   npm version patch --no-git-tag-version
   ```

   Use `--no-git-tag-version`. The release script creates the tag, and it stops if the tag already exists.

4. **Run the integration tests.** The release script runs only the unit tests. The integration tests need a local VS Code installation, so run them yourself first:

   ```powershell
   $env:VSCODE_EXECUTABLE_PATH = 'C:\Program Files\Microsoft VS Code\Code.exe'
   $env:VSCODE_EXTENSIONS_DIR = "$env:USERPROFILE\.vscode\extensions"
   npm run test:integration
   ```

5. **Optionally, test the package by hand.** Run `npm run package`, then install `dist/empinken-<version>.vsix` in VS Code (see [Install](README.md#install)) and try it on a notebook.

6. **Commit and push the version change:**

   ```sh
   git commit -am "Release v0.1.1"
   git push
   ```

7. **Do a dry run.** This runs every check, the unit tests and packaging, but publishes nothing:

   ```sh
   npm run release -- --dry-run
   ```

8. **Publish:**

   ```sh
   npm run release
   ```

9. **Check the release** on the [releases page](https://github.com/codepilots/vscode-empinken/releases). If needed, edit the generated notes there to highlight changes for users.

## What `npm run release` does

[`scripts/release.js`](scripts/release.js) stops before building anything unless:

- the GitHub CLI is installed and signed in;
- there are no uncommitted changes;
- the current branch is `main`, and it matches `origin/main` after fetching;
- neither a `v<version>` tag nor a release with that tag already exists.

It then:

1. runs `npm run test:unit`;
2. runs `npm run package` to build `dist/empinken-<version>.vsix`;
3. runs `gh release create v<version>` targeting the current commit, with the title `Empinken v<version>`, release notes generated from commits and pull requests since the previous release, and the VSIX attached;
4. fetches the new tag.

With `--dry-run`, it stops after step 2 and prints the release it would create.

## Troubleshooting

| Message | Fix |
|---|---|
| `commit or stash your changes first` | Commit or stash your changes. Files listed by `git status` count, including untracked ones. |
| `releases must be made from main` | Switch to `main` and merge your changes into it. |
| `local main must match origin/main` | Run `git pull` or `git push` as appropriate. |
| `v<version> already exists` | Increase the version (step 3). |
| `GitHub CLI is not installed or not signed in` | Install `gh` and run `gh auth login`. |

**If a release is wrong,** delete it and its tag, fix the problem, and release again:

```sh
gh release delete v<version> --cleanup-tag --yes
git tag -d v<version>
```

Avoid reusing a version number that other people may already have downloaded. Publish a new patch version instead.
