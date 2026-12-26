# web

## 4.15.0

### Minor Changes

- [#393](https://github.com/TutlyLabs/Tutly/pull/393) [`fc3c6fe`](https://github.com/TutlyLabs/Tutly/commit/fc3c6fe6dc8ce6489a229369005a998d55b5ac94) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Hidden tests run on their own now, after the visible ones and without a network. Only assignments with hidden tests take longer for it. The runner no longer needs a folder on the server: `WORK_DIR` and `WORK_DIR_HOST` can go. Update the orchestrator and the browser image together.

### Patch Changes

- [#508](https://github.com/TutlyLabs/Tutly/pull/508) [`5c0d3a2`](https://github.com/TutlyLabs/Tutly/commit/5c0d3a20507a48900b035a4b09f51f53fdf1a207) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Newer versions of packages that Tutly is built with.

- [#476](https://github.com/TutlyLabs/Tutly/pull/476) [`fe97e17`](https://github.com/TutlyLabs/Tutly/commit/fe97e178060b9d6385ee6717912e9feece624155) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Files can be removed for good 90 days after their owner deleted them, unless a note, a message or anything else still uses them. Off until `REMOVE_DELETED_FILES` is set.

## 4.14.3

### Patch Changes

- [#475](https://github.com/TutlyLabs/Tutly/pull/475) [`913310f`](https://github.com/TutlyLabs/Tutly/commit/913310fe8e5f15ead0243dd95208ad103bb03cf3) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The page of connected services only receives what it shows, and answers with personal data are not kept by the browser.

- [#493](https://github.com/TutlyLabs/Tutly/pull/493) [`7e22118`](https://github.com/TutlyLabs/Tutly/commit/7e221181ba3fbe20c9cf7c82d2e62a397e4ad07e) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Light and dark follow the setting of the system again until somebody chooses one of them.

- [#481](https://github.com/TutlyLabs/Tutly/pull/481) [`cdf56f5`](https://github.com/TutlyLabs/Tutly/commit/cdf56f57bf3f25767681f38f2f3284cb58174e47) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Keep headings, lists and line breaks when a text from the old editor is opened to change it. The boxes of checklists can be seen and ticked again.

- [#483](https://github.com/TutlyLabs/Tutly/pull/483) [`e288ab1`](https://github.com/TutlyLabs/Tutly/commit/e288ab17b65710448f759336f223224dd01402fc) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - What a person decides about their own account, such as their devices and connected programs, is up to them alone, also while staff view Tutly as them.

- [#485](https://github.com/TutlyLabs/Tutly/pull/485) [`cb811d5`](https://github.com/TutlyLabs/Tutly/commit/cb811d53ae7f2eba99ed28e3e76e0cced8b0472c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Watching a class without a network no longer shows a message every minute. The place in the video is kept and sent later, as before.

## 4.14.2

### Patch Changes

- [#440](https://github.com/TutlyLabs/Tutly/pull/440) [`2366dfd`](https://github.com/TutlyLabs/Tutly/commit/2366dfdb41d9e3c6e119cff442bbd7b4e1e9a672) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - A person who signs in with a first password now gets a page to choose their own, and then lands where they wanted to go. When the first password has run out, Tutly says so and tells them to ask their college for a new one.

- [#463](https://github.com/TutlyLabs/Tutly/pull/463) [`be945f5`](https://github.com/TutlyLabs/Tutly/commit/be945f5194dd02eff907b9fe3dcabba84f24c546) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - A first password that has run out no longer stands in the way once staff set a new one or the person resets it by email. A password is always chosen by the person it belongs to.

- [#424](https://github.com/TutlyLabs/Tutly/pull/424) [`153816c`](https://github.com/TutlyLabs/Tutly/commit/153816c501d62cd13d7dae23841897e410dddd2e) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The date a temporary password expires is now kept out of every response, like the password itself. Creating a person with a chosen password no longer leaves an empty temporary-password field on the result.

- [#454](https://github.com/TutlyLabs/Tutly/pull/454) [`c3d3e49`](https://github.com/TutlyLabs/Tutly/commit/c3d3e495d5263a51c27819aca1bd030334915e3d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Colleges can now have individual features switched on or off. A `modules` map on the organization holds the switches, and a shared helper reads each one so the same answer gates both the menu and the server. The AI assistant and the course-outcomes report start off until a college turns them on.

- [#414](https://github.com/TutlyLabs/Tutly/pull/414) [`f1c19c7`](https://github.com/TutlyLabs/Tutly/commit/f1c19c7ff347b5b5dc08588a6722574ef7a78e63) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Show answers of the assistant as text and tables only, with links to pages of Tutly.

- [#419](https://github.com/TutlyLabs/Tutly/pull/419) [`65f706a`](https://github.com/TutlyLabs/Tutly/commit/65f706a4ea4fb69754e1b28e7dbb4e1aae2e141d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Show how many classes a course has really had on its statistics page. Every course said 13.

- [#419](https://github.com/TutlyLabs/Tutly/pull/419) [`3f8c90f`](https://github.com/TutlyLabs/Tutly/commit/3f8c90f8f8bcf5bf96c8d2b3ce1e369567634ee3) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Keep every value in its own cell when a report or a list of users is exported for a spreadsheet, also with a comma or a quote in a name. A name can no longer run as a formula there.

- [#468](https://github.com/TutlyLabs/Tutly/pull/468) [`3b73657`](https://github.com/TutlyLabs/Tutly/commit/3b73657d384af1b7b4b7f016922cbec2eeeb2670) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The app no longer writes changes that wait for a connection into the cache it saves on the device.

- [#453](https://github.com/TutlyLabs/Tutly/pull/453) [`f34da71`](https://github.com/TutlyLabs/Tutly/commit/f34da7181bf9f8ae8e25727a62e4d3ce95e9e3f4) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The sign-in form now submits over POST and stays disabled until the page is interactive, so the email and password are never placed in the page URL.

- [#388](https://github.com/TutlyLabs/Tutly/pull/388) [`48508ec`](https://github.com/TutlyLabs/Tutly/commit/48508ec3b4f1ab9bb0286a0522759994eba03775) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - New people can sign in for the first time with a temporary password that is shown to staff once and never stored in the clear. A session holding one can do nothing but set a real password, and staff can hand fresh ones to accounts that cannot sign in yet.

## 4.14.1

### Patch Changes

- [#377](https://github.com/TutlyLabs/Tutly/pull/377) [`856beac`](https://github.com/TutlyLabs/Tutly/commit/856beac33407cccb9bd1731a3f23430395f6ed7d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - A new version of the runner can be compared with the one before: `src/compare.ts` runs the newest hand-ins again and shows where the results differ, how long they take and how much memory they need. It changes nothing.

- [#371](https://github.com/TutlyLabs/Tutly/pull/371) [`6d96974`](https://github.com/TutlyLabs/Tutly/commit/6d969741c2632498bd130816a1a01d6d010f7bfc) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Keep the text of deleted chat messages on the server. Members still see that a message was deleted.

## 4.14.0

### Minor Changes

- [#330](https://github.com/TutlyLabs/Tutly/pull/330) [`7ff735d`](https://github.com/TutlyLabs/Tutly/commit/7ff735d15c17649773d1578fa7971598b987299d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Assignments can be copied into another course of the same college, many in one step and each into a class of its own. Text, starter code, tests and settings come along; hand-ins, marks and test runs do not. A copy can be taken back until a student has started. The pages for it follow.

### Patch Changes

- [#280](https://github.com/TutlyLabs/Tutly/pull/280) [`6303bbe`](https://github.com/TutlyLabs/Tutly/commit/6303bbe4bf767898cb6b126372da560cdb5318ea) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - New passwords are stored with Argon2id, and an account still on the older format is upgraded in place at its next successful sign-in. Everyone keeps their current password; nobody is signed out or asked to reset.

- [#337](https://github.com/TutlyLabs/Tutly/pull/337) [`da548db`](https://github.com/TutlyLabs/Tutly/commit/da548db5c580fcf65938299fe2c933d932372d8b) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Prepare coding exercises: one description of a run for the app and the runner, and one way to compare an output. Nothing changes for anyone yet.

- [#348](https://github.com/TutlyLabs/Tutly/pull/348) [`9ab550b`](https://github.com/TutlyLabs/Tutly/commit/9ab550bc68f8905bda2bdb7a9aa81db62f3fa757) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Assignments that belong to no class can be handed in from the playground, also by students without a mentor or an email address.

- [#332](https://github.com/TutlyLabs/Tutly/pull/332) [`8e46cd6`](https://github.com/TutlyLabs/Tutly/commit/8e46cd63bdd440d5477f1a99fc55c78bdbd151ee) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Files that are hidden from students stay in the file list for staff who edit the assignment, with a small mark. They used to disappear from it after saving. Renaming, moving or copying such a file keeps it hidden.

## 4.13.1

### Patch Changes

- [#322](https://github.com/TutlyLabs/Tutly/pull/322) [`744915d`](https://github.com/TutlyLabs/Tutly/commit/744915d06b8d01c57aaf801235aaa05aa956eceb) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tell students about a class they missed when its attendance report is uploaded or corrected, once a super admin turns this notice on.

- [#336](https://github.com/TutlyLabs/Tutly/pull/336) [`03442b0`](https://github.com/TutlyLabs/Tutly/commit/03442b09ee1c617fe68096b4c610f9c6f04c7cc4) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Previews of code run on their own, apart from the rest of the app. Projects that use local storage or cookies keep working in them.

- [#329](https://github.com/TutlyLabs/Tutly/pull/329) [`45d12c3`](https://github.com/TutlyLabs/Tutly/commit/45d12c3b5e59c2ee8424085bbb319cce1568b608) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Production now refuses to start without a real `BETTER_AUTH_SECRET` or `DATABASE_URL`, naming the variable at fault in the log. Object storage turns off with a clear error when its keys are missing, instead of falling back to a placeholder credential.

## 4.13.0

### Minor Changes

- [#295](https://github.com/TutlyLabs/Tutly/pull/295) [`f9cc958`](https://github.com/TutlyLabs/Tutly/commit/f9cc9582600ce7c80e9722f743aecaf4a50385c6) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Show the names in an attendance report that match no student, and let staff place them.

- [#268](https://github.com/TutlyLabs/Tutly/pull/268) [`d269ae5`](https://github.com/TutlyLabs/Tutly/commit/d269ae528c594645753a152567a46dfe80b85df1) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Profiles are visible to people in the same college only. Without signing in, nobody can look one up by its username.

- [#279](https://github.com/TutlyLabs/Tutly/pull/279) [`0a67a0c`](https://github.com/TutlyLabs/Tutly/commit/0a67a0cc39be87107435adeabe9f02aa01bd348b) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tell students about new classes, new assignments and published scores, in the app and on their phone. Messages are grouped, phones stay silent at night, and everyone can choose what they receive.

- [#269](https://github.com/TutlyLabs/Tutly/pull/269) [`9bc5c66`](https://github.com/TutlyLabs/Tutly/commit/9bc5c66d6e22d1a8f63c8a008c9485e45f62ba3a) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - YouTube videos continue where you left off, and uploads no longer lose your place when you close the page.

### Patch Changes

- [#299](https://github.com/TutlyLabs/Tutly/pull/299) [`90b4af7`](https://github.com/TutlyLabs/Tutly/commit/90b4af776fef876afe65ffc79b39ddd2dc6dfbb2) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Open profiles in the phone app: links to a profile from the menu, search, notifications, statistics and reports used to lead nowhere there. A shared profile link that opens the app now shows the profile too.

- [#301](https://github.com/TutlyLabs/Tutly/pull/301) [`4a7378e`](https://github.com/TutlyLabs/Tutly/commit/4a7378eaab536ede7e56b8a3689cc4cdf54f90f3) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Pulled two transitive dependencies up to their patched versions to clear known security advisories.

- [#303](https://github.com/TutlyLabs/Tutly/pull/303) [`7f3754f`](https://github.com/TutlyLabs/Tutly/commit/7f3754f865bb65e20fad4be39918fffdef100504) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Easier to use on phones: the end of the class notes is no longer hidden behind the menu, assignment titles are readable in the list, small buttons are easier to tap, and pages move less while they load.

- [#316](https://github.com/TutlyLabs/Tutly/pull/316) [`1d5e333`](https://github.com/TutlyLabs/Tutly/commit/1d5e333f55f760c8597cb2cec033534cdef32f6b) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tests an instructor hides with the "Hidden" switch stay hidden: their names, messages and number no longer reach students, and hiding a second file is saved.

- [#262](https://github.com/TutlyLabs/Tutly/pull/262) [`6620c4e`](https://github.com/TutlyLabs/Tutly/commit/6620c4e59b73ce2d8505fe68cb2d15ff3a7c6bc8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Prepare the sidebar, top bar and phone tabs of the new look. They only show when the new look is on.

- [#304](https://github.com/TutlyLabs/Tutly/pull/304) [`e16e7b7`](https://github.com/TutlyLabs/Tutly/commit/e16e7b7d873c5a5e788ed8e96f9ade62fd809fd0) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add the rows, headings and panels that the pages of the new look share. They only show when the new look is on.

- [#260](https://github.com/TutlyLabs/Tutly/pull/260) [`14c1dae`](https://github.com/TutlyLabs/Tutly/commit/14c1dae58b521e077cba5da1425be576cba16de6) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Prepare the colours, type and components of the new look behind a switch. Nothing changes for anyone until it is turned on.

- [#320](https://github.com/TutlyLabs/Tutly/pull/320) [`b92b057`](https://github.com/TutlyLabs/Tutly/commit/b92b057db9bae9d30b837a5d6c67e60a186c3d9f) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Open your own profile inside the installed app from "View Profile", "Preview" and the account menu. These links led nowhere there.

- [#313](https://github.com/TutlyLabs/Tutly/pull/313) [`8fe25db`](https://github.com/TutlyLabs/Tutly/commit/8fe25dbe5a42a095889c850e078807649988c059) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The playground editor no longer drops letters when you type fast or your computer is busy.

- [#219](https://github.com/TutlyLabs/Tutly/pull/219) [`200d6fb`](https://github.com/TutlyLabs/Tutly/commit/200d6fbceaad4f560cbc10993a663650eb33f834) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Passwords now go through one shared module that can verify both the current and a stronger hash format. Existing passwords keep working, and this release does not change how new passwords are stored.

- [#278](https://github.com/TutlyLabs/Tutly/pull/278) [`fba63b1`](https://github.com/TutlyLabs/Tutly/commit/fba63b1653228bc84523d90172790cad0abf95b5) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Choose who can see your profile: only you, your college, or anyone with your link. Pick a link that is easy to share, hide parts of the page, and see what others will see before you open it.

## 4.12.0

### Minor Changes

- [#201](https://github.com/TutlyLabs/Tutly/pull/201) [`7fa44dd`](https://github.com/TutlyLabs/Tutly/commit/7fa44dddc78b6428d90f0ea8b1937017b4b0823d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Limit repeated sign-ins, password resets, uploads, AI requests, searches and code runs per account, and say how long to wait. A classroom on one network can now sign in at the same time.

- [#283](https://github.com/TutlyLabs/Tutly/pull/283) [`128f3e7`](https://github.com/TutlyLabs/Tutly/commit/128f3e77da6b81c78be25e9d79b83e27a3821521) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Import users in the background with progress and a list of the rows that failed.

### Patch Changes

- [#226](https://github.com/TutlyLabs/Tutly/pull/226) [`ec11d84`](https://github.com/TutlyLabs/Tutly/commit/ec11d84277457202c1b7d76ec55f5e1572d4492e) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Try password reset emails again when the email service has a problem, and keep chat notifications when the server restarts.

- [#282](https://github.com/TutlyLabs/Tutly/pull/282) [`f1036aa`](https://github.com/TutlyLabs/Tutly/commit/f1036aa5b3acdb3de63aae9919b3fdf58fa49a99) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Say what went wrong when an outside service is down, save coding profiles while a platform cannot be reached, and accept the same attendance sheet twice.

- [#297](https://github.com/TutlyLabs/Tutly/pull/297) [`cdef430`](https://github.com/TutlyLabs/Tutly/commit/cdef43096c8f16e0640c169ff476b03c15a5b114) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The still report-only content security policy now allows the YouTube player script and the Crisp help-chat assets, so neither is flagged once it is enforced.

- [#290](https://github.com/TutlyLabs/Tutly/pull/290) [`8eb1a88`](https://github.com/TutlyLabs/Tutly/commit/8eb1a889372e060e0b3f1a255b706fbe465dc47b) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The activity and user management lists count people correctly and accept several filters at once.

- [#272](https://github.com/TutlyLabs/Tutly/pull/272) [`c0ef3d3`](https://github.com/TutlyLabs/Tutly/commit/c0ef3d3c798cfefcfc8d1dd56450672e4bb873e9) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The schedule shows assignments and holidays on one day only, live classes at their real time, and its links open the right page.

- [#289](https://github.com/TutlyLabs/Tutly/pull/289) [`45e295b`](https://github.com/TutlyLabs/Tutly/commit/45e295bcafceaa3a6df592d905a538927eb02da3) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The HSTS header now sends `includeSubDomains` and `preload` only on our own hosts. A college that points its own domain at us gets a plain `max-age`, so we never force https across the rest of its domain.

- [#291](https://github.com/TutlyLabs/Tutly/pull/291) [`4e457fa`](https://github.com/TutlyLabs/Tutly/commit/4e457facf14365ca95de4b1bbc316294924b95d2) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Managing the people of a course stays fast in large organisations, and a student can be left without a mentor again.

- [#298](https://github.com/TutlyLabs/Tutly/pull/298) [`f780b3c`](https://github.com/TutlyLabs/Tutly/commit/f780b3c2198f821cd5bff0b0adf40263409e3d59) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Course charts always show the current numbers.

- [#257](https://github.com/TutlyLabs/Tutly/pull/257) [`c622fb6`](https://github.com/TutlyLabs/Tutly/commit/c622fb69122e445300ea9de6bd429b44a6f92b1f) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Open classes, assignments and playgrounds faster on slow connections: the text editor, the video player and the export tools are downloaded only when they are needed.

- [#256](https://github.com/TutlyLabs/Tutly/pull/256) [`891f2dd`](https://github.com/TutlyLabs/Tutly/commit/891f2dd773258fa4fb4aa0c99c94957881693915) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Assignment lists, student progress and submissions to review load one page at a time, and "Not received from" lists every student who has not submitted.

- [#294](https://github.com/TutlyLabs/Tutly/pull/294) [`189e920`](https://github.com/TutlyLabs/Tutly/commit/189e920697b7ccb80310e359faa6800928b57ee4) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Notes, bookmarks, files, coding profiles and domains load one page at a time, and search finds people and class assignments it used to miss.

- [#273](https://github.com/TutlyLabs/Tutly/pull/273) [`4747540`](https://github.com/TutlyLabs/Tutly/commit/47475407d2f7cbb1303795ba503f2c09f1a3c6eb) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Switching between light and dark in a playground no longer throws away your code.

- [#284](https://github.com/TutlyLabs/Tutly/pull/284) [`b838630`](https://github.com/TutlyLabs/Tutly/commit/b838630c119dd19ac8ba95a301edc8adfe0b8577) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Show coding scores at once instead of waiting for every platform. They are refreshed every six hours.

## 4.11.0

### Minor Changes

- [#222](https://github.com/TutlyLabs/Tutly/pull/222) [`8abb59b`](https://github.com/TutlyLabs/Tutly/commit/8abb59b750f589a096a5e506bbe2cd007687c8c1) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Each assignment now counts once towards a student's points, with the best graded attempt. Until now every graded attempt was added up, so some totals are lower than before, even though no marks were changed or removed. A few are higher, because the leaderboard now includes assignments that are not linked to a class.

- [#246](https://github.com/TutlyLabs/Tutly/pull/246) [`dab9f94`](https://github.com/TutlyLabs/Tutly/commit/dab9f94e802a1a770d997cb152042350964ff94c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Staff can add a recording to a live class, and students see it once the class has ended. The start and end times of a live class are now saved in your own time zone.

- [#210](https://github.com/TutlyLabs/Tutly/pull/210) [`856f8f4`](https://github.com/TutlyLabs/Tutly/commit/856f8f408373b0773a7e6a8a1cca2de0ab1b3051) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add optional tracing and per-procedure latency and error metrics, exported over OTLP. Nothing is loaded or sent unless an endpoint is configured.

### Patch Changes

- [#232](https://github.com/TutlyLabs/Tutly/pull/232) [`a3c1a6c`](https://github.com/TutlyLabs/Tutly/commit/a3c1a6c042a648ac65f8e11695b9e24d66080ea3) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - People can sign in with their username in upper or lower case, whichever way it was entered when their account was created.

- [#261](https://github.com/TutlyLabs/Tutly/pull/261) [`a964ab5`](https://github.com/TutlyLabs/Tutly/commit/a964ab55951662b78ec28ffc26b897bcd1a33dd4) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Open pages faster on phones: the help chat is downloaded when someone opens it from the menu, and on larger screens only after the page itself.

- [#233](https://github.com/TutlyLabs/Tutly/pull/233) [`5edac54`](https://github.com/TutlyLabs/Tutly/commit/5edac545948608841347141d99c693e10bcd7cb6) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Managing accounts gives clear messages: a taken username or email address is named, an account with course records is kept and can be disabled instead, and an import can set a first password.

- [#258](https://github.com/TutlyLabs/Tutly/pull/258) [`3b7a0e7`](https://github.com/TutlyLabs/Tutly/commit/3b7a0e703a91111c5fefeb616a2acce1a202fde5) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Set the due date of an assignment with one click: in 3 days, in a week or in two weeks. A due date now lasts until the end of that day in India instead of 5:30 in the morning, and the form explains what it means for students.

- [#247](https://github.com/TutlyLabs/Tutly/pull/247) [`9229e70`](https://github.com/TutlyLabs/Tutly/commit/9229e705f013c3e93ef8fe132016723b8e5e50c0) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Marked work says "Evaluated" with your score, such as "Evaluated, 18/20", instead of "Submitted".

- [#216](https://github.com/TutlyLabs/Tutly/pull/216) [`0e43b3d`](https://github.com/TutlyLabs/Tutly/commit/0e43b3d64449c2d38cfd90563ca4b04697d03f8d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Apply assignment limits, artifact access and test scores from the assignment itself.

- [#215](https://github.com/TutlyLabs/Tutly/pull/215) [`d907962`](https://github.com/TutlyLabs/Tutly/commit/d9079626bb87318a248c644698cbd6fedc4b1c72) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Reports, statistics and the cohort glimpse open much faster, and long student lists are paged.

- [#248](https://github.com/TutlyLabs/Tutly/pull/248) [`c626df9`](https://github.com/TutlyLabs/Tutly/commit/c626df9180c18fe9a1afa1dcb1f02c1dd1dbf511) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Holidays now belong to the college that adds them. They no longer appear in other colleges, and other colleges can no longer change them.

- [#229](https://github.com/TutlyLabs/Tutly/pull/229) [`5d1fcde`](https://github.com/TutlyLabs/Tutly/commit/5d1fcde1d0d9f5bf2e85cb8ffabf4672aa1c3bce) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Deleting a class now removes its attendance too, and an assignment that students have worked on is kept with a clear message instead of an error.

- [#208](https://github.com/TutlyLabs/Tutly/pull/208) [`d8e3e70`](https://github.com/TutlyLabs/Tutly/commit/d8e3e70832dcbc9140c236415a8e68211ad19ef9) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Community groups, member lists and notifications load less data and open faster.

- [#255](https://github.com/TutlyLabs/Tutly/pull/255) [`08f1af9`](https://github.com/TutlyLabs/Tutly/commit/08f1af9d212e9a620d70b6bbf213fb65b478a77a) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Keep live classes at the time staff entered.

- [#254](https://github.com/TutlyLabs/Tutly/pull/254) [`6bf9ed1`](https://github.com/TutlyLabs/Tutly/commit/6bf9ed1141259d5f237f8c7f9371fe7d5a14feea) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Staff can give a mark of 0. An empty field means no mark, and clearing a mark removes it

- [#228](https://github.com/TutlyLabs/Tutly/pull/228) [`13381ef`](https://github.com/TutlyLabs/Tutly/commit/13381ef4170f2712f7fb0b79e32d8abe11140885) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Attendance pages load one page at a time, and a mentor's percentages only count classes of that course.

- [#200](https://github.com/TutlyLabs/Tutly/pull/200) [`cb831bd`](https://github.com/TutlyLabs/Tutly/commit/cb831bdcaf159e18a62f644afd6c873623313595) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Leaderboards load one page at a time and rank each course within its own mentor group.

- [#234](https://github.com/TutlyLabs/Tutly/pull/234) [`3024d99`](https://github.com/TutlyLabs/Tutly/commit/3024d995fc0490899f062f2b32ad4f1ccdfd9d24) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Keep public profiles out of search engines and give the same answer for unknown, private and disabled profiles.

- [#211](https://github.com/TutlyLabs/Tutly/pull/211) [`2a93dce`](https://github.com/TutlyLabs/Tutly/commit/2a93dce5b435cf7cb131412fec7051d563963b3e) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Dashboards, certificates and profiles load faster and take student totals from one shared definition.

- [#270](https://github.com/TutlyLabs/Tutly/pull/270) [`db123ce`](https://github.com/TutlyLabs/Tutly/commit/db123ce54a8c853c654a5dc7f1008c8c31d2b321) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Load logos, icons and drawings faster: the picture files are up to 60 times smaller and stay in the browser for a day.

- [#267](https://github.com/TutlyLabs/Tutly/pull/267) [`4b918cb`](https://github.com/TutlyLabs/Tutly/commit/4b918cb1a4a46a8154b4aceb04997ed5de26f3e8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - See a change as soon as it is saved. Marks, feedback, due dates, courses, folders, the schedule, holidays, documents and profiles showed the old value until the page was reloaded, and correcting a mark a second time could save nothing.

- [#238](https://github.com/TutlyLabs/Tutly/pull/238) [`75053b9`](https://github.com/TutlyLabs/Tutly/commit/75053b93b57dbf7a4b5a9c24b2f95f07fe77e571) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add liveness and readiness checks, JSON request logs with a request id, and a clean shutdown to the API. Web images built without a version still make browsers on the previous release reload.

- [#223](https://github.com/TutlyLabs/Tutly/pull/223) [`859f079`](https://github.com/TutlyLabs/Tutly/commit/859f07922dfb30b9f7879f9e80aebaba619a4382) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Shorten the session cache, re-check the account each request, and keep the session token out of the browser body.

- [#266](https://github.com/TutlyLabs/Tutly/pull/266) [`12f5322`](https://github.com/TutlyLabs/Tutly/commit/12f53221d5aba0eb6afb0e51869a55c02797d7b8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Points for tests now come only from the test runner and from staff. A test run a student starts for themselves is still kept and shown back to them, but it no longer changes their points or the review status, and it is not listed to staff as a result.

- [#237](https://github.com/TutlyLabs/Tutly/pull/237) [`7072988`](https://github.com/TutlyLabs/Tutly/commit/707298839198b756f6fbb364943fcc62cdc5fabc) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add optional tracing and job metrics to the workers. A trace now continues from the web request through the queue to the job.

## 4.10.0

### Minor Changes

- [#198](https://github.com/TutlyLabs/Tutly/pull/198) [`b32a766`](https://github.com/TutlyLabs/Tutly/commit/b32a766f8b61c4b631098abfaedc64ddb56db060) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add separate liveness and readiness checks to the web app and both workers, and finish open requests and running jobs before stopping. The video worker image starts again. A browser still on the previous version reloads after a release instead of failing to load files.

### Patch Changes

- [#242](https://github.com/TutlyLabs/Tutly/pull/242) [`28daeef`](https://github.com/TutlyLabs/Tutly/commit/28daeefc41fb5494b86bd35dae5ae35727aaba72) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The assignment lists no longer say "Under review" for work that has been marked.

- [#220](https://github.com/TutlyLabs/Tutly/pull/220) [`be69f2c`](https://github.com/TutlyLabs/Tutly/commit/be69f2c687ae498c3b1a23649664afe086354dcb) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Open course statistics faster in large courses.

- [#240](https://github.com/TutlyLabs/Tutly/pull/240) [`2dbcbe3`](https://github.com/TutlyLabs/Tutly/commit/2dbcbe398eb9147fa037a7eb9933e731f9ada697) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Certificates no longer carry a fixed instructor signature and now name the college. Downloading a certificate works again.

- [#241](https://github.com/TutlyLabs/Tutly/pull/241) [`00741c9`](https://github.com/TutlyLabs/Tutly/commit/00741c976d7d9d9bbd4f93d4ce3c0f3e34dedf10) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Class notes are safe when you come back to a class, you can write the first note of a class, and a live class shows its recording after it has ended.

- [#213](https://github.com/TutlyLabs/Tutly/pull/213) [`c510eae`](https://github.com/TutlyLabs/Tutly/commit/c510eaeaa980c84154449ecb7cf9b02366db9550) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Double clicks and retries no longer create duplicate submissions, test runs, scores or chat messages, and the submission limit holds when two requests arrive together.

- [#206](https://github.com/TutlyLabs/Tutly/pull/206) [`9e7b99c`](https://github.com/TutlyLabs/Tutly/commit/9e7b99cf83d18d8f9eb9dfd96744b5b3445cc1b0) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Stop requests from hanging when an outside service is slow or down.

- [#239](https://github.com/TutlyLabs/Tutly/pull/239) [`9b94ce1`](https://github.com/TutlyLabs/Tutly/commit/9b94ce17f2780a4b1c3481350ec3fc9fc91b0837) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Downloading a report as a PDF works again.

- [#227](https://github.com/TutlyLabs/Tutly/pull/227) [`71e8978`](https://github.com/TutlyLabs/Tutly/commit/71e89788fb7e9bc5ef40ce5e7e3c5228634359e1) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add HSTS, framing, nosniff, referrer and permissions headers, and a report-only content security policy.

- [#193](https://github.com/TutlyLabs/Tutly/pull/193) [`a0a1b18`](https://github.com/TutlyLabs/Tutly/commit/a0a1b180ed9acee6493130d9df3155db5a40f302) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Every server log line is now JSON with a request id that follows a request from the web app to the workers, plus user and organization ids. Emails, tokens, passwords, request bodies and query arguments are redacted.

- [#243](https://github.com/TutlyLabs/Tutly/pull/243) [`c14ebb8`](https://github.com/TutlyLabs/Tutly/commit/c14ebb8e3a5de5624595d0744730832e4062955e) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The users table shows a change as soon as it is saved, without reloading the page.

- [#244](https://github.com/TutlyLabs/Tutly/pull/244) [`3c506ee`](https://github.com/TutlyLabs/Tutly/commit/3c506eeb45baad0804e119d6db633e0106305a87) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Changing the volume no longer restarts a YouTube class video.

## 4.9.3

### Patch Changes

- [#191](https://github.com/TutlyLabs/Tutly/pull/191) [`82d4f87`](https://github.com/TutlyLabs/Tutly/commit/82d4f87216244e2a940a92b34111a1d9c7c620c2) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tighten organisation checks on account administration.

- [#202](https://github.com/TutlyLabs/Tutly/pull/202) [`1c6421d`](https://github.com/TutlyLabs/Tutly/commit/1c6421dd9b9ad41c674532ea47976b3ee4a6c313) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Run static previews in their own origin and tighten markdown rendering.

- [#203](https://github.com/TutlyLabs/Tutly/pull/203) [`4a9cb1b`](https://github.com/TutlyLabs/Tutly/commit/4a9cb1bef5503f4b11afacbff69766336150c114) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tighten repository access checks and upload handling.

- [#196](https://github.com/TutlyLabs/Tutly/pull/196) [`95713ce`](https://github.com/TutlyLabs/Tutly/commit/95713ce1dc080ac9ab0441c48e4d5effa2aa79f2) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Scope class, leaderboard and attendance data to the viewer.

- [#192](https://github.com/TutlyLabs/Tutly/pull/192) [`1a847f0`](https://github.com/TutlyLabs/Tutly/commit/1a847f0d6070a82ecb2d3d28dfba69b18f4fab31) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tighten organisation checks on courses, assignments, files and videos.

- [#197](https://github.com/TutlyLabs/Tutly/pull/197) [`c6cd1d9`](https://github.com/TutlyLabs/Tutly/commit/c6cd1d9a89cde1f4cd8692f1bf288390210979d7) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tighten account management checks and trim profile and people responses.

## 4.9.2

### Patch Changes

- [#182](https://github.com/TutlyLabs/Tutly/pull/182) [`52ea1ff`](https://github.com/TutlyLabs/Tutly/commit/52ea1ff3e7e3f4e8fc0ab8f57994eb647e53a80c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Show the selected assignment's details when switching between assignments without a full page reload.

- [#180](https://github.com/TutlyLabs/Tutly/pull/180) [`afca88c`](https://github.com/TutlyLabs/Tutly/commit/afca88c364668d5686a2f42d5576d69177efbd97) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Searching submissions on an assignment no longer swaps the page for a loading skeleton on every keystroke or clears the search box. The current results stay on screen while the filter loads, and the URL updates once typing pauses without adding a history entry per keystroke.

- [#176](https://github.com/TutlyLabs/Tutly/pull/176) [`fd25d3e`](https://github.com/TutlyLabs/Tutly/commit/fd25d3eafab3fbb041ddb74692584b5892d823bb) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Remove chat and mention notifications when the message they refer to is deleted, so deleted message text is no longer visible in notifications.

- [#177](https://github.com/TutlyLabs/Tutly/pull/177) [`aad7b2e`](https://github.com/TutlyLabs/Tutly/commit/aad7b2e3a194fac4f2e8709d6e2a2b81ea9640d0) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Let instructors edit the username on a single saved attendance record, or delete the record, without re-importing the whole session.

- [#167](https://github.com/TutlyLabs/Tutly/pull/167) [`f0ba941`](https://github.com/TutlyLabs/Tutly/commit/f0ba94139a20f0616fd54a2a91205135448fd83e) Thanks [@KollaUpendra](https://github.com/KollaUpendra)! - Fix unreadable score and feedback inputs when editing a submission evaluation.

- [#166](https://github.com/TutlyLabs/Tutly/pull/166) [`c6695fc`](https://github.com/TutlyLabs/Tutly/commit/c6695fc5a4ab4b720ef5b000a8348ad7c8eab2e1) Thanks [@askarthikey](https://github.com/askarthikey)! - Add MCP tools to list, create, update and delete courses. They follow the web app's rules: only instructors create courses, course managers update them, and only the creating instructor can delete one. Deleting a course detaches its classes, assignments and enrolments rather than deleting them.

- [#178](https://github.com/TutlyLabs/Tutly/pull/178) [`4798aaa`](https://github.com/TutlyLabs/Tutly/commit/4798aaa01f216add0d4691c72796ec09c0e539b3) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Recover cleanly from a dead session: a stored bearer token the server no longer accepts is dropped so it cannot shadow a valid session cookie, and an `UNAUTHORIZED` API response re-checks the session so an expired one redirects to sign-in instead of leaving the app half signed in.

- [#181](https://github.com/TutlyLabs/Tutly/pull/181) [`416b1d7`](https://github.com/TutlyLabs/Tutly/commit/416b1d771646f7326d1042edbd8f40e32fd55bba) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Fix rows-per-page and page navigation on paginated tables so every change applies immediately, including on slow connections.

- Updated dependencies [[`c6695fc`](https://github.com/TutlyLabs/Tutly/commit/c6695fc5a4ab4b720ef5b000a8348ad7c8eab2e1)]:
  - @tutly/mcp-tools@0.0.2

## 4.9.1

### Patch Changes

- [#173](https://github.com/TutlyLabs/Tutly/pull/173) [`80e1948`](https://github.com/TutlyLabs/Tutly/commit/80e1948e256fd4690ec2f9139560e3da21a7fcd3) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Upgrade better-auth to 1.7.29. The MCP OAuth server now runs on `@better-auth/mcp` (built on `@better-auth/oauth-provider`), with a consent page at `/oauth/consent`. Existing MCP client registrations need to be recreated.

- [#171](https://github.com/TutlyLabs/Tutly/pull/171) [`c78e367`](https://github.com/TutlyLabs/Tutly/commit/c78e367be094f75581db666e743b4185743a755c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Patch security advisories and update dependencies to their latest releases within the current major.

  Upgrades better-auth to 1.6.35 (API keys now come from `@better-auth/api-key`), Next.js to 16.5, simple-git to 4, adm-zip to 0.6, sharp to 0.35 and xlsx to 0.20.3. The git proxy only forwards known smart-HTTP endpoints, and the video worker no longer logs environment-derived values.

- Updated dependencies [[`c78e367`](https://github.com/TutlyLabs/Tutly/commit/c78e367be094f75581db666e743b4185743a755c)]:
  - @tutly/mcp-tools@0.0.1

## 4.9.0

### Minor Changes

- [#163](https://github.com/TutlyLabs/Tutly/pull/163) [`764624c`](https://github.com/TutlyLabs/Tutly/commit/764624ce5e7e99ae25cbd972e62f3421b13435b8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add a remote MCP server so Claude and ChatGPT can connect over OAuth.

  `POST /mcp` serves the same 13 tools as `@tutly/mcp` using Streamable HTTP,
  authorized by OAuth 2.1 rather than an API key. better-auth acts as the
  authorization server, so a connector never holds a long-lived credential:
  users click Connect, sign in with their Tutly account, and access is revoked
  by revoking the grant. Adds the RFC 9728 and RFC 8414 discovery documents the
  MCP spec requires.

  Tool definitions move to `@tutly/mcp-tools` so the stdio and remote hosts
  cannot drift; procedures run in-process here, so there is no second network
  hop. Also reserves the `mcp` subdomain, which an organization could otherwise
  claim.

## 4.8.0

### Minor Changes

- [#158](https://github.com/TutlyLabs/Tutly/pull/158) [`98f5b7c`](https://github.com/TutlyLabs/Tutly/commit/98f5b7ca02a2b3bd17a47a0fbfb8e4f1f58a1489) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add API-key authentication and an agent-facing tRPC surface.

  Requests to `/api/trpc` now authenticate with a browser cookie, a session
  bearer token, or a `tutly_sk_*` API key. All three resolve to an identically
  enriched session, and `ctx.authMethod` records which was used.

  Adds `agent.*` procedures for class and assignment authoring: name-to-id
  lookup, plus list/get/upsert/delete for both. `agent.assignments.upsert`
  creates an assignment, its workspace config and its whole test suite in one
  transaction. Writes accept `dryRun` and deletes report their blast radius
  first.

- [#159](https://github.com/TutlyLabs/Tutly/pull/159) [`62920bd`](https://github.com/TutlyLabs/Tutly/commit/62920bd006db6daebf7c2a2e6ea12a03a4bbbb01) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add attendance import and ship the Tutly MCP server.

  `agent.attendance.import` reconciles a meeting participant report against the
  course roster. Identities resolve in confidence order (email, username, full
  name, roll-number prefix) and every row is reported as matched, ambiguous or
  unmatched, with absentees listed and prefix-only matches counted separately.
  Re-importing overwrites instead of failing.

  `@tutly/mcp` exposes the `agent.*` router as 13 MCP tools over stdio, so Claude
  Code, Claude Desktop, Cursor and other MCP clients can drive class, assignment
  and attendance work with an API key.

## 4.7.1

### Patch Changes

- [#151](https://github.com/TutlyLabs/Tutly/pull/151) [`6272ab9`](https://github.com/TutlyLabs/Tutly/commit/6272ab9c259a7020823f3e2f1b89b57f03141182) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Fix the playground "Run Tests" button and the evaluate page layout.

  - **Run Tests now actually runs the tests.** The IDE's green button drives Sandpack's internal run control by clicking it, but looked it up via `button[title="Run tests"]` — Sandpack's `RoundedButton` never forwards `title` to the DOM, so the lookup always missed and the button silently reset to idle after 5s. It now matches the classes Sandpack does emit, and waits up to 20s so a cold bundler boot doesn't give up early.
  - **Sandpack's floating play button is hidden again.** The rule targeting `.sp-preview-actions` never matched inside the tests panel (that wrapper only carries a generated class there), which is why the black play button stayed visible in the bottom-right corner and was the only control that worked.
  - **Evaluate page runs edge to edge.** Dropped the page padding (`!p-0`) on `/assignments/evaluate`.
  - **Right-hand sandbox is no longer clipped.** Viewport heights inside a container that already sits below the app header (`max-h-[95vh]` around an `h-screen` playground) pushed the bottom of the sandbox out of view; the panel group, playground, and submission list now size to their container.

## 4.7.0

### Minor Changes

- [#117](https://github.com/TutlyLabs/Tutly/pull/117) [`aa9b4fb`](https://github.com/TutlyLabs/Tutly/commit/aa9b4fb81a12ea3b1bd6ffac28f2e0372aad32f5) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Pluggable S3-compatible object storage for assignment templates + submissions.

  - new `@tutly/storage` package built on FlyDrive; one env flip switches between MinIO (dev) and R2/AWS (prod) with zero code change
  - hierarchical keys: `org/{orgId}/courses/{courseId}/assignments/{assignmentId}/{template,submissions/{id}}/` — easy to browse and scope
  - template = file blobs + `tutly.json` sidecar holding `template / options / customSetup / fileMeta`; submissions store only the editable subset, with hidden/solution/test files served from the (always-fresh) template at read time so instructor edits propagate without re-submission
  - new visibility policy (`@tutly/api/lib/template-policy`) enforces the same rules on reads (`mergeForAudience`) and writes (`filterSubmissionInput`):
    - hidden from student: `fileMeta.hidden: true`, paths under `/__hidden__/`, `/solution/*`, `/solution.ts`, `*.solution.*`
    - never persisted in submissions: all of the above + `*.test.ts` / `*.spec.tsx` etc.
  - Sandpack Configuration Editor modal replaced with a file-based editor: instructors edit `/tutly.json` directly in their file tree and use a `FileFlagsBar` strip above Monaco for per-file toggles (`hidden`, `visible by default`, `read-only`, `active`) with tooltips that spell out exactly how each flag affects storage and the student view
  - `HiddenTestsModal` removed — hidden tests now live in the template with `fileMeta.hidden: true` (or under `/__hidden__/`)
  - runner claim route merges full template + submission overrides so Jest sees the test files alongside student code
  - schema env: new `STORAGE_S3_ENDPOINT / REGION / BUCKET / ACCESS_KEY / SECRET_KEY / FORCE_PATH_STYLE`

## 4.6.0

### Minor Changes

- [#113](https://github.com/TutlyLabs/Tutly/pull/113) [`e6e3690`](https://github.com/TutlyLabs/Tutly/commit/e6e36909eee80bf7db445b330884d78e264d77d2) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Server-side Jest test runner for SANDBOX assignments.

  - new `runner-orchestrator` worker runs each student submission in a locked-down `tutly-jest-runner` container (--network=none, memory/cpu/pids caps, no-new-privileges, cap-drop=ALL)
  - visible tests run in-browser as before for fast feedback; submit now also enqueues a `SubmissionTestRun` that the orchestrator picks up via `/api/test-runner/claim` and reports back via `/api/test-runner/callback` with an HMAC service token
  - instructors author hidden tests in a new "Hidden Tests" dialog in the sandbox editor; files live in `Attachment.hiddenTestFiles` and never reach the student
  - admin dashboard gets live status badge, per-row "Rerun tests" and "View report" buttons, and a top-bar "Rerun all submissions" action (instructor-only, 5-minute soft rate limit)
  - mentor dashboard shows per-student tests passed/failed counts
  - student view shows aggregate-only counts until the assignment deadline; visible-test failures unlock after the deadline; hidden tests never leak to students
  - schema additions: `Attachment.hiddenTestFiles`, `SubmissionTestRun.jestReport / errorMessage / attempt / triggeredByUserId`, index `(assignmentId, createdAt)`
  - new GH Action `deploy-runner-orchestrator-production.yml` builds both images and pings Coolify

## 4.5.0

### Minor Changes

- [#111](https://github.com/TutlyLabs/Tutly/pull/111) [`5e56701`](https://github.com/TutlyLabs/Tutly/commit/5e5670103bdb349dfee3f70e36ac95a16ead71fd) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - UX pass across instructor and student surfaces, plus a sandbox privacy fix.

  - **Sandbox**: solution files marked `hidden: true` or under `/solution/` are now stripped server-side for students who haven't submitted yet. Settings dialog hidden from students; IDE file explorer locked in student mode.
  - **Assignment IDE**: the brief now lives in the IDE sidebar as the default tab instead of a separate left panel, freeing ~30% horizontal room for the editor. Works from `submissionId` alone — no `assignmentId` required.
  - **Tutor activity**: list view is now the default. Added last-seen preset chips (Online / Last hour / Last 24h / Last 7d / Idle 24h+ / Never logged in) backed by new API filter operators and live counts. Search refetches inline instead of unmounting the page. "Notify" is now a community DM.
  - **Tutor statistics**: stacked Submissions bar (evaluated / pending / not-submitted) with rich tooltips showing submit % and eval %. Attendance bar tooltip shows present / absent / eligible / rate. Pie chart legend. Opaque centre card. Full-width attendance heatmap. Fixed a mentor-side 404 caused by a bad server redirect path.
  - **Tutor report**: pill-style course nav, themed Select filters, uniform table styling.
  - **Courses**: filter / sort toolbar on course detail; manage page defaults to Enrolled tab with a Notify-in-community CTA and a slimmer projected query; New course card matches row height.
  - **Coding leaderboard**: cohort-scoped (students see only their same-mentor cohort, mentors see mentees), respects `isProfilePublic`, default list view rendered as a column-aligned table with one column per platform.
  - **Dashboard**: student mentor inline under greeting; removed the standalone "Your Mentor" banner.
  - **Theme + chrome**: tightened dark surface hierarchy, lighter default Card shadow, header padding so it doesn't bump against the sidebar, sidebar reservation breakpoint moved to `md:` so tablet widths don't leave dead space, Downloads hidden from desktop sidebar, Workspace Providers gated behind a feature flag, `/tutor/video-runs` hidden from mentors and role-guarded.

## 4.4.0

### Minor Changes

- [`120e164`](https://github.com/TutlyLabs/Tutly/commit/120e164ee828687f459f722ef3280d01548abf30) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Playground IDE rewrite on a self-hosted Sandpack bundler.

  - New IDE (file tree, Monaco editor with tabs + split panes, console / problems / tests panel, preview, settings, command palette, optional 2-way local folder sync) replacing the old `SandpackCodeEditor` + `SandpackPreview` layout at `/playgrounds` and `/playgrounds/sandbox`.
  - Sandpack bundler is now served from `/sandpack` on the same origin, built from `ghcr.io/tutlylabs/sandbox` and copied into `apps/web/public/sandpack` at image build time. `NEXT_PUBLIC_SANDPACK_BUNDLER_URL` controls the iframe URL; `NEXT_PUBLIC_SANDPACK_STATIC_BUNDLER_URL` is no longer read.
  - Template chooser now lists only browser-runnable templates (static, vanilla, react, vue, svelte, solid, angular, …). Legacy keys (`vite-*`, `nextjs`, `node`, `astro`) are aliased to the closest equivalent so existing assignments keep loading.
  - Static-template preview rendered via `srcDoc` with debounced updates and a per-file inline CSS / JS pipeline — strips root-relative `<link>` / `<script>` refs that would 404 inside the sandboxed iframe.
  - Submission flow (`Submit.tsx`, `SubmitAssignment`, `SandboxHeader`) is unchanged; the new IDE just consumes the same `useSandpack()` files.

## 4.3.0

### Minor Changes

- [#105](https://github.com/TutlyLabs/Tutly/pull/105) [`383a90d`](https://github.com/TutlyLabs/Tutly/commit/383a90df626c3da5f9e9a35c85b3859cba59def8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Self-hosted HLS class video pipeline.

  - New `video-worker` package: BullMQ + ffmpeg transcoder that consumes raw uploads from S3 and produces adaptive HLS (480p / 720p / 1080p) with a source-aware ladder.
  - Web: HLS upload UI with drag/drop and multipart resumable upload (≥50 MB); Vidstack-based player with server-side resume position and `captionsUrl` support; offline downloads on Capacitor with quality picker, pause / resume / ETA, and a per-viewer watermark on the offline page.
  - New `/tutor/video-runs` admin view for monitoring transcode jobs; in-app notifications when a transcode finishes or fails; stuck-job watchdog.
  - Access scoping on `videos.getStatus` by enrollment; HEAD-based size verification on upload; timing-safe worker secret compare.
  - "Add class" CTA on the course detail page so freshly created courses aren't a dead-end for instructors.
  - `dev:video-worker` script in the root `package.json` mirroring `dev:web` / `dev:landing`.

## 4.2.0

### Minor Changes

- [#101](https://github.com/TutlyLabs/Tutly/pull/101) [`dafc3c7`](https://github.com/TutlyLabs/Tutly/commit/dafc3c785da41c1d956a0bdafec445b721795fe8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - - **Workspace Mode**: Implemented complete workspace assignment submission mode allowing students to code directly in a browser-embedded VS Code connected to a local agent.
  - **S3 Architecture**: Refactored S3 client for MinIO and Cloudflare R2 compatibility, automatically omitting unsupported encryption headers locally.
  - **Data Models**: Added 8 new database schema models to track workspace configurations, test runs, and instructor reviews.
  - **Security & Stability**: Fixed codeQL alerts by parsing endpoint URLs strictly and rate-limiting the local development server.

## 4.1.0

### Minor Changes

- [#99](https://github.com/TutlyLabs/Tutly/pull/99) [`5862164`](https://github.com/TutlyLabs/Tutly/commit/5862164433a7dddd54eb5f2076bff807361512c7) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Community + public profile rebuild.

  - Community: course channels (admins post), per-mentor cohort groups, configurable posting policy, audit messages, search, replies, reactions, pinning, file uploads, @mentions.
  - Public profile at `/u/[username]`: hero, projects, experience, education, coding profiles with brand icons, GitHub-style activity heatmap, verified badge, ghost-preview placeholders that open inline editors.
  - Reusable `UserAvatar` and `UserLink` components used everywhere users are rendered.
  - Sidebar: notifications dot, mentor cohort section, polished user menu.
  - Dashboard: instructor and mentor stat cards refreshed to match student layout.
  - Backfill script `db:sync-groups` to populate course + mentor groups for existing courses.

## 4.0.1

### Patch Changes

- [`88390ce`](https://github.com/TutlyLabs/Tutly/commit/88390ce989f572e727959a6af4b66026d7c39312) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Native OAuth + auth-state fixes for the mobile app.

  - **Push notifications**: fix infinite `deviceTokens.register` loop. The mutation hook return value was in the effect's dep array, so every mutation re-render re-armed the listeners and re-triggered registration. Effect now depends on `[userId]` only, mutating handlers are read via a ref, and a module-level `{ userId, token }` cache dedupes across remounts and account switches.
  - **Biometric lock**: fix infinite re-prompt after unlock. The `appStateChange` listener was registered _after_ the first biometric prompt opened, so we missed the `isActive: false` event; on return `lastBackgroundedAt` was `null` and the `Infinity` fallback always re-locked. Listener now armed before the first prompt, `null` means "don't lock", state resets after each consumed background event. Added a `promptingRef` reentrancy guard.
  - **Biometric prompt title**: removed the duplicate "Unlock Tutly" caused by passing both `androidSubtitle` and `reason`. Now only `androidTitle: reason`.
  - **Logout cleanup**: `useLogout` now also clears the biometric-lock preference, the React Query cache (in-memory + persisted), and resets the Crisp session so the chat on the sign-in screen no longer carries the previous user's identity.
  - **Crisp on public pages**: the mobile-hide CSS was being applied by the root-layout `<Crisp />` instance (which has no `user`), hiding Crisp on every mobile page including sign-in. Now only applies when `user` is provided (protected layout).
  - **Sign-in / sign-up logo**: replaced the hardcoded `T` placeholder with the actual `/icon.png`.
  - **Native OAuth (Google / GitHub)**: rebuilt the flow to actually sign users in instead of stranding them on `learn.tutly.in` after the redirect.
    - `tutly://` deep-link scheme registered (`AndroidManifest`, `Info.plist`).
    - New `/auth/native-oauth-start` route handler initiates the OAuth flow on the server so the state cookie lands in the in-app browser's cookie jar (fixes `state_mismatch`).
    - New `/auth/native-bridge` page reads the just-set Better-Auth session cookie and 302s to `tutly://auth/callback?token=…&next=…`.
    - `SocialSignin` opens the start URL in `@capacitor/browser` on native instead of redirecting the WebView.
    - `AppLifecycle` catches the `tutly://auth/callback` deep link, stores the bearer token in localStorage, closes the in-app browser, and navigates to `next`.
  - **Sidebar header**: clicking the org/logo header now navigates to `/dashboard`.
  - **Header polish**: full segmented sun/moon switch + role label on desktop, single icon-button toggle on mobile; rounded `cmd+k` search trigger.
  - **Tooling**: added `apps/web/.prettierignore` and expanded `eslint.config.mjs` ignores so `android/`, `ios/`, `out/`, `.next/`, `dist/`, `build/`, `.cap-stash/`, vscode public assets, lockfiles, and minified files are skipped — speeds up format/lint runs and keeps Turbo cache stable.

## 4.0.0

### Major Changes

- [#96](https://github.com/TutlyLabs/Tutly/pull/96) [`3c1e32b`](https://github.com/TutlyLabs/Tutly/commit/3c1e32bc739ace52ff66596512c1cd9a84e37e46) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - End-to-end UI overhaul — every page made fully responsive on mobile + desktop, with a native-app feel on small screens.

  **Shell & navigation**

  - `ProtectedShell` renders the full `AppShellSkeleton` (sidebar + header + padded body) while the session resolves, so users never see a blank screen on first load.
  - Mobile sidebar opens as a full sheet (was rendering as an icon-strip on `forceClose` pages); clicking the sidebar header logo navigates to `/dashboard`.
  - Standardized header — full segmented sun/moon switch + role label on desktop, single icon-button toggle on mobile; rounded `cmd+k` search trigger.
  - Crisp chat hidden on mobile signed-in pages and reachable from the user menu.

  **Dashboard**

  - Blue hero with stat cards overlapping into the bottom on desktop (white plates, blue accents, centered trio); 3-up grid on mobile with centered icon/value/label.
  - Assignments widget: mobile drops the search to its own row; table scrolls horizontally with a sticky header.

  **Class detail**

  - Notes header collapsed into a single row; "Add tag" pill reveals the tag input on demand.
  - Compact mobile title row with inline class-list trigger; class assignments rendered as single-row items (icon-only link button + 3-dot menu).
  - Removed double padding so assignments and notes sit cleanly without dead space.

  **Assignments**

  - Mobile: course picker is a `Select` on the right of the title; filter chips become a segmented pill bar below.
  - Desktop: courses chips on the left, filter pill bar on the right, all in one row.
  - Cards/rows now `cursor-pointer`.

  **Schedule**

  - Max-width container, denser month/week/year cells, narrow weekday labels on mobile.
  - Day view time labels (`12:00 AM` etc.) no longer wrap; right-aligned with proper `shrink-0`.
  - Year view rebuilt with circular date chips and `bg-primary` event dots.

  **Leaderboard**

  - Podium 2-1-3 with bottoms aligned flush (top-only padding, no scale transforms); subtle amber accent on rank 1; long names truncate.

  **Profile**

  - Hero avatar is the upload target with hover camera/spinner overlay; removed the duplicate 192px avatar inside BasicDetails.
  - Hardcoded grays swept to design tokens; tabs sit in a horizontal scroll area on mobile.

  **Cross-cutting**

  - Single `LayoutContent` gutter (`p-4 sm:p-6`) — pages that wrapped their own padding now use `!p-0` overrides where they need to be full-bleed.
  - Consistent `max-w-7xl` page widths; tightened `space-y-5` defaults to `space-y-4` on mobile.
  - Stat skeletons mirror final layouts (icon position, padding, card chrome) so the shimmer doesn't shift on hydration.
  - Replaced hardcoded `text-gray-*` / `border-gray-*` with `text-muted-foreground` / `border-border` across stats, tutor pages, schedule, etc.

## 3.6.0

### Minor Changes

- [#94](https://github.com/TutlyLabs/Tutly/pull/94) [`c8bc8af`](https://github.com/TutlyLabs/Tutly/commit/c8bc8af2d6af2a06dca021efb873ad88ee6b823c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Native mobile polish — push notifications, deep links, biometric lock, offline cache, haptics, native share, app icon badge.

  - Capacitor platform detection (`isNative`, `useIsNative`, `usePlatform`)
  - StatusBar follows app theme; safe-area insets on header + bottom nav (top/bottom/left/right)
  - Android back button → router.back() / exitApp; foreground refresh; cold-start launch URL routing
  - Keyboard scroll-into-view on focus; tap-outside dismiss
  - Haptics on toasts (success/warning/error) + bottom nav tab clicks
  - Native share sheet for certificate downloads; in-app browser for drive presigned URLs
  - Biometric lock with 60s background timeout; toggle in user menu
  - Universal/app links (AASA + assetlinks.json + Associated Domains entitlement + autoVerify intent-filter)
  - Push notifications end-to-end: `DeviceToken` model + tRPC router + `firebase-admin` sender wired into existing notify flow
  - Offline cache via TanStack `persistQueryClient` with Capacitor Preferences; offline banner; auto-pause + resume mutations
  - App icon badge synced to unread notification count
  - iOS deployment target bumped 13.0 → 15.0 (badge plugin requirement)
  - Release pipeline: APK now actually attaches to GitHub Release on every main push (was gated on `published == 'true'` which `changesets/action` only sets for npm publishes)

## 3.5.0

### Minor Changes

- [#92](https://github.com/TutlyLabs/Tutly/pull/92) [`ee9e798`](https://github.com/TutlyLabs/Tutly/commit/ee9e79836dfd103aa4d3d8acfabee6c543c79bc1) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Launch native iOS and Android mobile apps via Capacitor. The Next.js codebase ships unchanged on the web (`output: "standalone"`) and as a static export inside the native shell (`output: "export"`, gated by `NEXT_PUBLIC_BUILD_TARGET=capacitor`).

  - iOS + Android scaffolds (`apps/web/{ios,android}`) with `in.tutly.app` bundle ID
  - Auto-generated app icons + splash screens (light + dark) for all densities
  - Bearer-token auth + tRPC over CORS-protected `/api/*` middleware
  - All `(protected)` pages converted to client components; dynamic routes flattened to `?id=` siblings
  - Android APK release pipeline: changeset merge → signed APK attached to GitHub Release `tutly-mobile-vX.Y.Z`
  - Monorepo packages extracted: `@tutly/{api,auth,db,hooks,ui,utils}`
  - CI hardening: CodeQL fixes for password generation, command injection, URL scheme checks, request forgery
