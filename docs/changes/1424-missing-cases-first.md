# Missing cases are found before the code (#1424)

- The builder read (`Pass: builder`) also reads the code and lists the missing cases under `## Cases`, at most 5.
- The test-writer, and the builder on small work, turn them into tests, test every Spec values row and report `Cases:`.
- With tests already committed, the cases go to a test-writer before the build.
