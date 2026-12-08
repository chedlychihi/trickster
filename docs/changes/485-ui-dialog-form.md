Dashboard (#406 part 10): the Board's dialogs are one `dialog` component and its forms drawn in place are one
`inlineForm` (`scripts/dashboard/ui/dialog.js`, `form.js`). The Edit and Idea dialogs take the mock's 676 px frame with
Cancel left and `Ctrl Enter` and the action right, each dialog has a close button at the top right, and the picture
dialog fills the window with Previous and Next. Ctrl Enter sends every inline form, text typed in the story panel holds
the live update until it is sent or cancelled, and a click inside a section or menu no longer sends a Look verdict.
