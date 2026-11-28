"""WhiteChristmasSync control surface for Ableton Live 12 (White Christmas Practice).

Lets the White Christmas Practice app (Ableton Sync page, admin only) export the
songs of WHITE CHRISTMAS.als through Live's own Export dialog and upload them to R2.
Completely separate from the band's TSPWork; both can be selected at once.
Install: copy this WhiteChristmasSync folder to
  ~/Music/Ableton/User Library/Remote Scripts/
then pick "WhiteChristmasSync" in an empty Control Surface slot in Live's
Settings > Link, Tempo & MIDI (Input/Output: None).
"""
import importlib

from . import whitechristmassync


def create_instance(c_instance):
    importlib.reload(whitechristmassync)
    return whitechristmassync.WhiteChristmasSync(c_instance)
