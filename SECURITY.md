# Security policy

SanjayaWatch stores credentials for databases, servers and metrics systems, so we treat security
reports as the highest priority.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private vulnerability reporting on this repository
(Security → Report a vulnerability). Include the affected version, steps to reproduce and the impact.

We aim to acknowledge reports within 3 working days and to agree a disclosure date with you.

## Supported versions

Until 1.0, only the latest release receives security fixes.

## Deployment note

The current version has no built-in authentication. Do not expose it to the internet; bind it to
localhost or place it behind a VPN or an authenticating reverse proxy.
