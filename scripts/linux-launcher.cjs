const { chmod, rename, writeFile } = require('node:fs/promises')
const { join } = require('node:path')

// Electron 38's native Wayland surface can clip scaled content. Start Linux
// packages through XWayland until the bundled Electron handles that correctly.
exports.default = async function linuxLauncher(context) {
  if (context.electronPlatformName !== 'linux') return
  const launcher = join(context.appOutDir, context.packager.executableName)
  const binary = `${launcher}-bin`
  await rename(launcher, binary)
  await writeFile(launcher, `#!/bin/sh
dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export OZONE_PLATFORM=x11
exec "$dir/${context.packager.executableName}-bin" --ozone-platform=x11 "$@"
`)
  await chmod(launcher, 0o755)
}
