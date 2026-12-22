"""Run native gateway and note parser integration checks."""
import subprocess,sys
subprocess.run([sys.executable,"gateway_test.py"],check=True)
