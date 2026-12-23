# Aivenue CLI

The Aivenue CLI (`aivenue`) is a customizable command line coding agent.

![Aivenue CLI Demo](./media/demo.gif)

## Tool approvals

The interactive CLI rings the terminal bell when a tool needs approval.
Set `AIVENUE_NOTIFICATION_SOUND=0` to silence it. Redirected output and
headless runs stay silent.

`--auto` and explicit allow rules do not override terminal security checks.
Commands requiring confirmation prompt in interactive mode and are denied
in headless mode. Blocked commands cannot be approved.

## Installation

The CLI is not published to npm yet. Build it from source:

```bash
# from the repository root
node ./scripts/build-packages.js
cd extensions/cli
npm install
npm run build
npm link   # puts `aivenue` on your PATH
```

See [BUILD.md](./BUILD.md) for details on the build.

## Usage

```bash
aivenue
```

### Headless Mode

Headless mode (`-p` flag) runs without an interactive terminal UI, making it perfect for:

- Scripts and automation
- CI/CD pipelines
- Docker containers
- VSCode/IntelliJ extension integration
- Environments without a TTY

```bash
# Basic usage
aivenue -p "Generate a conventional commit name for the current git changes."

# With piped input
echo "Review this code" | aivenue -p

# JSON output for scripting
aivenue -p "Analyze the code" --format json

# Silent mode (strips thinking tags)
aivenue -p "Write a README" --silent
```

**TTY-less Environments**: Headless mode is designed to work in environments without a terminal (TTY), such as when called from VSCode/IntelliJ extensions using terminal commands. The CLI will not attempt to read stdin or initialize the interactive UI when running in headless mode with a supplied prompt.

### Session Management

The CLI automatically saves your chat history for each terminal session. You can resume where you left off:

```bash
# Resume the last session in this terminal
aivenue --resume

# List recent sessions and choose one to resume
aivenue ls

# List sessions in JSON format (for scripting)
aivenue ls --json
```

## Command Line Options

- `-p`: Run in headless mode (no TUI)
- `--config <path>`: Specify agent configuration path
- `--resume`: Resume the last session for this terminal
- `<prompt>`: Optional prompt to start with

## Environment Variables

- `AIVENUE_CLI_DISABLE_COMMIT_SIGNATURE`: Disable adding the Aivenue commit signature to generated commit messages
- `FORCE_NO_TTY`: Force TTY-less mode, prevents stdin reading (useful for testing and automation)

## Commands

- `aivenue`: Start an interactive chat session
- `aivenue ls`: List recent sessions with TUI selector to choose one to resume

### Session Listing (`aivenue ls`)

Shows recent sessions, limited by screen height to ensure it fits on your terminal.

- `--json`: Output in JSON format for scripting (always shows 10 sessions)

## TTY-less Support

The CLI fully supports running in environments without a TTY (terminal):

```bash
# From Docker without TTY allocation
docker run --rm my-image aivenue -p "Generate docs"

# From CI/CD pipeline
aivenue -p "Review changes" --format json

# From VSCode/IntelliJ extension terminal tool
aivenue -p "Analyze code" --silent
```

The CLI automatically detects TTY-less environments and adjusts its behavior:

- Skips stdin reading when a prompt is supplied
- Disables interactive UI components
- Ensures clean stdout/stderr output

For more details, see [`spec/tty-less-support.md`](./spec/tty-less-support.md).
