import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# config.py reads env vars once, at its first import, into module-level
# constants — whichever test file imports it first (directly or via auth.py)
# wins for the whole pytest session; a later file's os.environ assignment
# has no effect on the already-cached value. Set every config-affecting var
# here, in conftest, which pytest loads before any test module.
_TEST_DB = Path(tempfile.gettempdir()) / "read-more-books-test.db"
_TEST_DB.unlink(missing_ok=True)
os.environ["DATABASE_PATH"] = str(_TEST_DB)
os.environ.setdefault("WEB_ORIGIN", "http://localhost:3000")
os.environ.setdefault("CLERK_SECRET_KEY", "sk_test_fixture")
os.environ["SEED_ON_BOOT"] = "false"
