from setuptools import setup

setup(
    name="Last Signal",
    version="0.1.0",
    options={
        "build_apps": {
            "gui_apps": {"LastSignal": "main.py"},
            "platforms": ["win_amd64"],
            "plugins": ["pandagl"],
            "log_filename": "$USER_APPDATA/LastSignal/game.log",
            "log_append": False,
            "requirements_path": "requirements.txt",
        },
    },
)
