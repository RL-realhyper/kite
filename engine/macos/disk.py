from pathlib import Path

app = Path(defines["app"])
format = "ULMO"
filesystem = "HFS+"
files = [str(app)]
symlinks = {"Applications": "/Applications"}
icon = defines["icon"]
background = defines["background"]
hide_extensions = [app.name]
window_rect = ((240, 160), (660, 440))
default_view = "icon-view"
show_status_bar = False
show_tab_view = False
show_toolbar = False
show_pathbar = False
show_sidebar = False
icon_size = 128
text_size = 13
icon_locations = {app.name: (180, 236), "Applications": (480, 236)}
