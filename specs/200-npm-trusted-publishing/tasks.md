# Tasks

- [x] T001 Test both routes and every edge case in `test/npm-publish.test.js`, red first
- [x] T002 Test a second `setup-npm` call in `test/setup-npm.test.js` and the token expression in `test/create-github-release.test.js`, red first
- [x] T003 Build the two routes in `.github/actions/npm-publish/action.yml`
- [x] T004 Make a second call a no-op in `.github/actions/setup-npm/action.yml`
- [x] T005 Pass `registry` and the token expression in `_reusable-create-github-release.yml`
- [x] T006 Run the action's script with the real npm against a stand-in registry

## Surfaces

- [x] T007 `README.md`: npm bullets, secrets, permissions, composite actions, § Tests
- [x] T008 `_reusable-create-github-release.yml`: input and secret descriptions
- [ ] T009 Pull requests on the three calling repos
