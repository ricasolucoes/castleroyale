"""Validate staged files, including partial commits made with git commit -o."""
import os
import subprocess
import sys


def read(path):
    return subprocess.check_output(['git', 'show', ':' + path])


import re
root = 'apps/mobile/'
for filename in ('src/shared/components/buildingArt.ts', 'src/features/player/components/OnboardingScreen.tsx'):
    path = root + filename
    for asset in re.findall(r"""require\(['"]([^'"]+\.png)['"]\)""", read(path).decode()):
        read(os.path.normpath(os.path.join(os.path.dirname(path), asset.replace('@/', root + 'src/'))))
read(root + 'assets/onboarding/realm.prompt.md')
