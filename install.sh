#!/bin/bash
#
# Claude Tasks Runner - Installation Script
# Installs the native messaging host for Chrome/Chromium
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
echo "╔═══════════════════════════════════════════════════════════════╗"
echo "║           Claude Tasks Runner - Installation                  ║"
echo "╚═══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Get the directory where the script is located
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NATIVE_HOST_DIR="${SCRIPT_DIR}/native-host"
HOST_SCRIPT="${NATIVE_HOST_DIR}/claude_tasks_host.py"
MANIFEST_TEMPLATE="${NATIVE_HOST_DIR}/com.anthropic.claude_tasks.json"

# Check for required commands
check_requirements() {
    echo -e "${YELLOW}Checking requirements...${NC}"

    if ! command -v python3 &> /dev/null; then
        echo -e "${RED}Error: python3 is required but not installed.${NC}"
        exit 1
    fi
    echo -e "  ${GREEN}✓${NC} Python 3 found"

    if ! command -v claude &> /dev/null; then
        echo -e "${YELLOW}  ⚠ Claude Code CLI not found. Please install it:${NC}"
        echo -e "    ${BLUE}https://docs.anthropic.com/claude-code${NC}"
        echo ""
    else
        echo -e "  ${GREEN}✓${NC} Claude Code CLI found"
    fi

    if ! command -v git &> /dev/null; then
        echo -e "${RED}Error: git is required but not installed.${NC}"
        exit 1
    fi
    echo -e "  ${GREEN}✓${NC} Git found"
}

# Detect the operating system
detect_os() {
    case "$(uname -s)" in
        Darwin*)
            OS="macos"
            ;;
        Linux*)
            OS="linux"
            ;;
        MINGW*|MSYS*|CYGWIN*)
            OS="windows"
            ;;
        *)
            echo -e "${RED}Error: Unsupported operating system${NC}"
            exit 1
            ;;
    esac
    echo -e "${YELLOW}Detected OS:${NC} ${OS}"
}

# Get the Chrome extension ID
get_extension_id() {
    echo ""
    echo -e "${YELLOW}Extension ID Setup${NC}"
    echo -e "After loading the extension in Chrome, find its ID at chrome://extensions/"
    echo ""
    read -p "Enter the extension ID (or press Enter to skip for now): " EXTENSION_ID

    if [ -z "$EXTENSION_ID" ]; then
        EXTENSION_ID="EXTENSION_ID_PLACEHOLDER"
        echo -e "${YELLOW}⚠ Using placeholder. Remember to update the manifest later!${NC}"
    fi
}

# Install the native host script
install_host_script() {
    echo ""
    echo -e "${YELLOW}Installing native host script...${NC}"

    # Make the script executable
    chmod +x "${HOST_SCRIPT}"

    # Create symlink or copy to /usr/local/bin
    if [ -w "/usr/local/bin" ]; then
        ln -sf "${HOST_SCRIPT}" /usr/local/bin/claude-tasks-host
        echo -e "  ${GREEN}✓${NC} Installed to /usr/local/bin/claude-tasks-host"
    else
        echo -e "  ${YELLOW}Need sudo to install to /usr/local/bin${NC}"
        sudo ln -sf "${HOST_SCRIPT}" /usr/local/bin/claude-tasks-host
        echo -e "  ${GREEN}✓${NC} Installed to /usr/local/bin/claude-tasks-host"
    fi
}

# Install the native messaging manifest
install_manifest() {
    echo ""
    echo -e "${YELLOW}Installing native messaging manifest...${NC}"

    # Determine manifest directory based on OS and browser
    case "$OS" in
        macos)
            CHROME_MANIFEST_DIR="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
            CHROMIUM_MANIFEST_DIR="$HOME/Library/Application Support/Chromium/NativeMessagingHosts"
            ;;
        linux)
            CHROME_MANIFEST_DIR="$HOME/.config/google-chrome/NativeMessagingHosts"
            CHROMIUM_MANIFEST_DIR="$HOME/.config/chromium/NativeMessagingHosts"
            ;;
        windows)
            # Windows uses registry, handled separately
            ;;
    esac

    # Create manifest with correct path and extension ID
    MANIFEST_CONTENT=$(cat "${MANIFEST_TEMPLATE}" | \
        sed "s|/usr/local/bin/claude-tasks-host|${HOST_SCRIPT}|g" | \
        sed "s|EXTENSION_ID_PLACEHOLDER|${EXTENSION_ID}|g")

    # Install for Chrome
    if [ -d "$(dirname "$CHROME_MANIFEST_DIR")" ] || [ "$OS" = "macos" ]; then
        mkdir -p "$CHROME_MANIFEST_DIR"
        echo "$MANIFEST_CONTENT" > "$CHROME_MANIFEST_DIR/com.anthropic.claude_tasks.json"
        echo -e "  ${GREEN}✓${NC} Installed manifest for Chrome"
    fi

    # Install for Chromium
    if [ -d "$(dirname "$CHROMIUM_MANIFEST_DIR")" ]; then
        mkdir -p "$CHROMIUM_MANIFEST_DIR"
        echo "$MANIFEST_CONTENT" > "$CHROMIUM_MANIFEST_DIR/com.anthropic.claude_tasks.json"
        echo -e "  ${GREEN}✓${NC} Installed manifest for Chromium"
    fi
}

# Create workspace directory
create_workspace() {
    echo ""
    echo -e "${YELLOW}Creating workspace directory...${NC}"

    WORKSPACE_DIR="$HOME/claude-tasks-projects"
    mkdir -p "$WORKSPACE_DIR"
    echo -e "  ${GREEN}✓${NC} Created ${WORKSPACE_DIR}"
    echo -e "  ${BLUE}ℹ${NC} Your task projects will be stored here"
}

# Print success message
print_success() {
    echo ""
    echo -e "${GREEN}"
    echo "╔═══════════════════════════════════════════════════════════════╗"
    echo "║                  Installation Complete!                       ║"
    echo "╚═══════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"

    echo -e "${YELLOW}Next Steps:${NC}"
    echo ""
    echo "1. Load the extension in Chrome:"
    echo "   - Go to chrome://extensions/"
    echo "   - Enable 'Developer mode'"
    echo "   - Click 'Load unpacked'"
    echo "   - Select: ${SCRIPT_DIR}"
    echo ""

    if [ "$EXTENSION_ID" = "EXTENSION_ID_PLACEHOLDER" ]; then
        echo "2. Update the extension ID:"
        echo "   - Copy the extension ID from chrome://extensions/"
        echo "   - Run: $0 --update-id <extension-id>"
        echo ""
    fi

    echo "3. Go to tasks.google.com and start using Claude Tasks Runner!"
    echo ""
    echo -e "${BLUE}Workspace:${NC} ~/claude-tasks-projects"
    echo -e "${BLUE}Logs:${NC} ~/.claude-tasks-runner/native-host.log"
}

# Update extension ID in manifest
update_extension_id() {
    NEW_ID="$1"
    echo -e "${YELLOW}Updating extension ID to: ${NEW_ID}${NC}"

    case "$(uname -s)" in
        Darwin*)
            MANIFEST_PATH="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.anthropic.claude_tasks.json"
            ;;
        Linux*)
            MANIFEST_PATH="$HOME/.config/google-chrome/NativeMessagingHosts/com.anthropic.claude_tasks.json"
            ;;
    esac

    if [ -f "$MANIFEST_PATH" ]; then
        # Update the extension ID in the manifest
        sed -i.bak "s/chrome-extension:\/\/[^/]*\//chrome-extension:\/\/${NEW_ID}\//g" "$MANIFEST_PATH"
        rm -f "${MANIFEST_PATH}.bak"
        echo -e "${GREEN}✓ Updated manifest${NC}"
    else
        echo -e "${RED}Manifest not found. Please run install first.${NC}"
        exit 1
    fi
}

# Main
main() {
    # Check for --update-id flag
    if [ "$1" = "--update-id" ] && [ -n "$2" ]; then
        update_extension_id "$2"
        exit 0
    fi

    check_requirements
    detect_os
    get_extension_id
    install_host_script
    install_manifest
    create_workspace
    print_success
}

main "$@"
