Windows run on main (#1185): the process sweep imports its three PowerShell modules by full path with autoloading off; on GitHub's Windows one sweep took 12 to 24 s and now takes 0.2 s.
