# Local-only Founder conversation integration (draft source)

The existing website cockpit and existing OS mobile lab gateway can be used
through one local Founder interface without opening the gateway to the web.
The hosted Next deployment has no conversational proxy route.

After exact-head independent review, private host acceptance and separate
Founder activation approval: use the existing approved loopback-only Ollama
and mobile gateway setup from OS PR #183. Build the portal, then explicitly
set JARVIS_LOCAL_COCKPIT=1 and run npm run start:jarvis-local on the same host.
The launcher binds only 127.0.0.1:3100; the only conversational upstream is
127.0.0.1:8898/api/chat. Never run it behind a reverse proxy, Tailscale Serve
or public interface. Do not set the opt-in on a hosted deployment.

Visit http://127.0.0.1:3100/jarvis on that computer. The existing gateway
bearer token is entered in the local cockpit, held in tab memory and sent
only to the same-origin local transport. Dictate or type into the current
Ask field, then select Ask local AI. Model replies are separately labelled
unverified and identify the gateway snapshot freshness. Deterministic
portal status remains separate; a preview or static read model does not
become live because the model answers. Lock local AI to clear its token.

No task dispatch, provider API, spending, email, persistent memory, approval,
new authority or runtime activation is implemented. The gateway/model must
already be operating through their approved lab configuration. Tests use
fictional data, simulated browser speech and a synthetic transport responder.
