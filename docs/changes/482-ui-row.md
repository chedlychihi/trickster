Dashboard (#406 part 7): the Board's rows are one `row` component (`scripts/dashboard/ui/row.js`, looks `two` and `one`).
Agent rows and each running check's head are two-line rows, as in the agreed mock: story and title over role and last
file, "Working" and the elapsed time at the right. The goal is a tinted row in the sidebar. The Board's swimlanes no
longer share the `.lane` class with the Checks page, which is unchanged.
