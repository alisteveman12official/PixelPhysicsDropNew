# Security Spec
## Invariants
- A 'user' profile must be created by the user themselves. The `displayName` must be string. SearchTerms, if provided, must be length <= 10. `createdAt` must be server timestamp.
- A 'contraption' must belong to the `request.auth.uid`. Its `authorId` must match the user. `name` and `data` are string with max size limits. `createdAt` must be server timestamp.
- Users can view anyone's `user` profile.
- Users can view anyone's `contraption`.

## Payloads
- Ghost fields: Adding `isAdmin: true` to a contraption or user. Must be rejected.
- String size poisoning: Too large `name` > 100 or `data` > 1MB. Must be rejected.
- Spoofed userId / authorId. Must be rejected.
- Client generated timestamp. Must be rejected.

