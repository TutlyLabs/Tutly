# How submissions are tested

The runner opens every submission of a playground assignment in a real browser, with the same bundler as the editor, inside a container that is used once.

1. **The visible tests.** The work is opened together with the tests that students can read. Students see each result with its error.
2. **The hidden tests,** if there are any. The runner cuts the network of the container and only then sends the hidden tests in. They run on their own, next to the same work. When they are done, the container is gone with everything in it.

Students never see the name, the text or the number of hidden tests, and no error of them. They see whether the run has passed and their points. Staff see all of it.

A hidden test is a test file in a `__hidden__` folder, a solution file, or a file with the switch "Hidden". One rule decides this everywhere: `isHiddenFromStudent` in `packages/api/src/lib/template-policy.ts`.

## Writing hidden tests

- **There is no network.** Packages are there, also those that only hidden tests import, as long as they are in `package.json`. Data from the internet is only there if the work has asked for the same address in the first run. A test should bring its own data and replace `fetch`.
- The tests, the files `setupTests.js`, `.babelrc`, `babel.config.*`, `tsconfig.json` and `sandbox.config.json`, and everything below `/node_modules/` are always those of the template.
- App code cannot use `expect`, `it` and the other test tools, and cannot import a testing library.

## When results are not counted

A few checks that must fail run next to the hidden tests. When one of them passes or does not run, the test tools did not work as expected, and all hidden tests of that run count as failed. Staff see the reason at each of them. This can also happen in a project that is broken in an unusual way, so it says nothing about the student.

## What this kind of test cannot rule out

A test of a web page has to load the page. So the code of the submission and the test share one browser page, and code can always influence what happens around it. The runner keeps the test tools and the results out of reach, but it cannot prove that a page behaves the same outside of a test.

For exams, use exercises with input and output instead. There the program only gets the input, and its output is compared outside of the container.
