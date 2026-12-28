# A folder in use is left whole (#1389)

- On Windows a working folder that a program still uses is no longer half deleted at the clean-up: it stays whole, the clean-up says so and tries again later.
- A hand-off that cannot be deleted in the working folder is not copied to the main checkout and not named as moved.
- Costs are also measured when the project folder's drive letter is lower case.
