# Product architecture

The hierarchy is Workspace → Project → Storyboard → Shot → Layer. Scripts, creative libraries, settings, jobs, variants, exports, and activity belong to a project. Project settings are defaults; storyboard and shot values override them explicitly.

The vertical slice follows idea → script → storyboard → shot editor → animatic variant → approval/lock → render → export. AI never mutates an approved asset directly. Every generation starts from an immutable input snapshot and produces a new job output or variant.

Server authorization derives workspace identity from the HTTP-only session cookie. Client-supplied workspace IDs are not trusted.
