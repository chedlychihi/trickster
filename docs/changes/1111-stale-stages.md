Merged PRs now follow a non-Inbox story's matching PR and branch link before a story ref in the branch or title.
Each successful full watcher tick also recovers missed merge facts from its fresh PR view, including merges older
than the sync window, and dates Done by the PR's merge time. Recovery skips Inbox ideas, held stories, theme mains,
resolved stories and stories reopened on that PR. Ambiguous links from two open stories are left alone. Merge facts
are checked and appended under the store lock, so interrupted or simultaneous ticks do not duplicate them.
