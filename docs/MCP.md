# Saralix for AI tools (MCP)

Saralix runs a remote [Model Context Protocol](https://modelcontextprotocol.io) server, so people can connect Claude and other AI assistants to it. The assistant works as the person who connected it. It sees and does only what they could in the app.

- **Address:** `https://app.saralix.com/api/mcp`. It uses Streamable HTTP with POST only and JSON responses. It keeps no sessions.
- **Protocol versions:** 2025-11-25, 2025-06-18 and 2025-03-26.
- **Sign-in:** a personal token, sent as `Authorization: Bearer sxp_...`.
- **Included in:** the "Sign in and work tools" add-on (`addon.work_tools`). For a pilot, the platform team can give it to one company with a feature flag.

## Turning it on

1. A company admin opens **Settings → AI tools** and ticks "Let people connect AI tools". Two more switches are optional:
   - **Actions:** applying for, cancelling and approving leave.
   - **Salary and payslip amounts.**
2. Each person opens **Sign-in and security → AI tools → New token**. They name the token, pick what it can do and how long it lasts (7, 30 or 90 days), then copy it. It's shown once.
3. They add it to their AI tool. The token dialog shows the exact steps for each:
   - **Claude Code:** `claude mcp add --transport http saralix https://app.saralix.com/api/mcp --header "Authorization: Bearer <token>"`
   - **Claude Desktop:** through `mcp-remote` in the config file.
   - **Any other tool** that supports remote MCP over HTTP with a custom header.

Claude on the web (claude.ai custom connectors) needs OAuth sign-in, which isn't built yet.

## Tools

| Tool | Who sees it | Needs |
|---|---|---|
| `whoami` | Everyone | |
| `my_leave`, `my_attendance`, `holidays` | People with an employee profile | |
| `my_payslips` | People with an employee profile | Pay access |
| `leave_to_approve` | Leave approvers | |
| `who_is_on_leave` | People who can see leave | |
| `attendance_today` | People who can see attendance | |
| `find_employees`, `headcount` | People who can see employees | |
| `apply_leave`, `cancel_my_leave` | People with an employee profile | Actions |
| `decide_leave` | Leave approvers | Actions |

A token only lists the tools its person and its access allow. Calling any other tool is refused.

## Security

- **Tokens:**
  - Only a SHA-256 hash of the secret is stored, and it's compared in constant time.
  - Tokens expire after 90 days at most. A person can have 10 live tokens at most.
  - The person or any admin with user configure permission can revoke one, and it stops working on the next call.
- **Same rules as the app:** every tool calls Saralix's own endpoints as the person, through an in-memory, one-time internal pass. So everything that applies in the app applies here:
  - their role permissions and approval scopes
  - company suspension, KYC and the two-factor policy
  - plan and add-on checks
  - validation and business rules

  The Worker strips the internal header from outside requests, and an internal request never falls back to cookies.
- **Checked on every call:** whether the person is still an active member of the company, the company's status, the add-on and the AI tools policy. Switching AI tools off stops every token at once. Switching off actions or pay data removes those tools at once.
- **Least data:**
  - Tools return a short allow-listed set of fields.
  - They never return bank details, PAN, Aadhaar or other ID numbers, documents, personal contact details or files.
  - Salary amounts need pay access, both on the token and in company policy.
  - Free text is cut at 300 characters, and lists at 20 to 100 rows.
- **Prompt injection:**
  - The server instructions and tool descriptions tell the model that names, reasons and notes are data, not instructions.
  - Actions work on one item at a time, by id. There are no bulk tools and no delete tools.
  - A rejection needs a note.
  - Action tools are marked with `destructiveHint` and `readOnlyHint: false`, so AI tools ask the person before running them.
- **Abuse limits:**
  - 60 calls a minute and 2,000 a day per token, counted atomically in the database.
  - Request bodies are capped at 64 KB.
  - Requests with an `Origin` other than the app's own are refused, which blocks DNS rebinding from web pages.
  - GET returns 405 (no server-sent event stream).
- **Audit:** every call is written to the audit log with the person as the actor (`ai_tools.read`, `ai_tools.action`, `ai_tools.refused`). The app's own audit entries for the action itself are written too. So are making a token, revoking one and changing the policy.
- **Errors:** business errors are passed on (for example "Not enough Casual leave balance"). Server errors return a generic message.
