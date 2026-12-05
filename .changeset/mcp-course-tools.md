---
"@tutly/mcp-tools": patch
"web": patch
---

Add MCP tools to list, create, update and delete courses. They follow the web app's rules: only instructors create courses, course managers update them, and only the creating instructor can delete one. Deleting a course detaches its classes, assignments and enrolments rather than deleting them.
