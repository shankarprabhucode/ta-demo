.PHONY: setup check kernel-test solution-pull solution-push synth evals schemas build-env preflight

VENV := .venv
PY := $(VENV)/bin/python
ENV_URL ?= $(TA_ENV_URL)

setup:
	@command -v dotnet >/dev/null || echo "dotnet SDK not found: https://dotnet.microsoft.com/download (needed for the kernel)"
	@command -v pac >/dev/null || echo "pac CLI not found: dotnet tool install --global Microsoft.PowerApps.CLI.Tool"
	python3 -m venv $(VENV)
	$(PY) -m pip install --quiet --upgrade pip
	$(PY) -m pip install --quiet ruff jsonschema pyyaml

check: schemas kernel-test
	$(VENV)/bin/ruff check evals scripts provision
	$(VENV)/bin/ruff format --check evals scripts provision

schemas:
	$(PY) scripts/validate_schemas.py

kernel-test:
	cd kernel && dotnet test TA.Kernel.sln --nologo

synth:
	$(PY) evals/synthetic/generate.py --out evals/synthetic/output
	$(PY) evals/synthetic/demo_pack.py --src evals/synthetic/output --out docs/demo/demo-pack

evals:
	@cat evals/README.md

build-env:
	PATH="/opt/homebrew/opt/dotnet@8/bin:$$PATH" $(PY) provision/build_env.py --env-url "$(ENV_URL)" \
		$(if $(ACCOUNT),--account "$(ACCOUNT)") $(if $(FROM),--from $(FROM)) $(if $(DEMO),--demo-state)

preflight:
	$(PY) provision/00_preflight.py --env-url "$(ENV_URL)" $(if $(ACCOUNT),--account "$(ACCOUNT)")

solution-pull:
	pac solution export --name TAOS --path solutions/TAOS.zip --managed false --environment "$(ENV_URL)"
	pac solution unpack --zipfile solutions/TAOS.zip --folder solutions/ta_os --packagetype Unmanaged --allowDelete
	rm solutions/TAOS.zip

solution-push:
	pac solution pack --zipfile solutions/TAOS.zip --folder solutions/ta_os --packagetype Unmanaged
	pac solution import --path solutions/TAOS.zip --environment "$(ENV_URL)" --publish-changes
	rm solutions/TAOS.zip
