#!/bin/bash
# launch.sh BUILD(v185|insider|stable) [notebooks...]  -- isolated HOME/profile/extensions per build; run via a tracked background process
B=$1; shift; R=${EMPINKEN_RESEARCH:-$HOME/empinken-research}
case $B in stable) BIN=/usr/share/code/code;; insider) BIN=$R/vsc/insider/code-insiders;; *) BIN=$R/vsc/$B/code;; esac
export DISPLAY=:0 WAYLAND_DISPLAY=wayland-1 XDG_RUNTIME_DIR=/run/user/1000
export HOME=$R/home-$B; mkdir -p $HOME $R/profile-$B/User $R/ext-$B
[ -f $R/profile-$B/User/settings.json ] || cp $R/profile/User/settings.json $R/profile-$B/User/settings.json
exec $BIN --new-window --disable-gpu --disable-workspace-trust --remote-debugging-port=9333 --user-data-dir $R/profile-$B --extensions-dir $R/ext-$B ${NOREPO:+} $([ -z "$NOREPO" ] && echo --extensionDevelopmentPath=$R/repo) --extensionDevelopmentPath=$R/driver "$@"
