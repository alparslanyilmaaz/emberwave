# Contributing to Emberwave

**Open pull requests against `develop`.** GitHub may preselect `master` because it’s the default branch. Check the **base** dropdown before you submit.

## Start a change

Create a branch from the latest `develop`. Use `feature/` for new features and `fix/` for bug fixes. If you’re working from a fork, fetch `develop` from the original repository first. GitHub forks sometimes include only `master`.

For example, from a clone of your fork, run

```sh
git fetch https://github.com/alparslanyilmaaz/emberwave.git develop
git switch -c fix/rain-dropout FETCH_HEAD
```

## Open a pull request

1. Follow the [test setup](README.md#run-the-tests) and run `npm test`. For audio changes, also [load the extension](README.md#install-from-source) and listen in a real tab.
2. Commit your changes and push your branch to your fork.
3. Choose `alparslanyilmaaz/emberwave` as the base repository and `develop` as the base branch. Select your branch as the compare branch.
4. Describe what changed and how you tested it. For an audio bug, include the browser, scene, slider values and steps that reproduce it.
5. Check the **Chromium tests** result on the pull request and address any failures.

## Releases

`master` is the stable branch. The maintainer opens a release pull request from `develop` into `master` and merges it once the checks pass.

For each Chrome Web Store release, the maintainer tags the commit used to build the published ZIP. The tag matches the version in [manifest.json](extension/manifest.json) with a leading `v`, for example `v1.0.1`.
