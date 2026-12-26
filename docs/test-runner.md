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

# How coding exercises are tested

The types in `packages/utils/src/code-run` are the contract between the web app, the runner and the browser.

1. A container without a network gets the files and builds them once.
2. Every test is a new process in an empty folder, as a user who can write nowhere else. It gets the input of that test and nothing about the expected output.
3. The runner compares the output outside of the container. Then the container is thrown away.

Only the processor time of a program counts against its limit, so a busy server never fails a right solution. After three tests that are too slow, the rest are not run.

Hand-ins go before "Run", and after three hand-ins in a row one "Run" gets its turn. "Run" stores nothing: the result is kept in memory for ten minutes.

## Adding a language

1. An entry in `packages/utils/src/code-run/languages.ts`.
2. Its commands in `apps/runner-orchestrator/src/code/toolchains.ts` and a stage in `Dockerfile.code`.
3. A sample in `src/code/run-code.test.ts`. `pnpm -F runner-orchestrator test:code` builds all images and runs them.
4. The image in the workflow that releases the runner.
