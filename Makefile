.PHONY: setup check app-check kernel-test solution-pull solution-push solution-check release deploy deploy-kit synth evals schemas build-env preflight

VENV := .venv
PY := $(VENV)/bin/python
ENV_URL ?= $(TA_ENV_URL)

setup:
	@command -v dotnet >/dev/null || echo "dotnet SDK not found: https://dotnet.microsoft.com/download (needed for the kernel)"
	@command -v pac >/dev/null || echo "pac CLI not found: dotnet tool install --global Microsoft.PowerApps.CLI.Tool"
	@command -v node >/dev/null || echo "Node.js 22 not found: https://nodejs.org (needed for the code app)"
	@command -v pa >/dev/null || echo "pa CLI not found: npm install --global @microsoft/power-apps-cli (needed to push the code app)"
	python3 -m venv $(VENV)
	$(PY) -m pip install --quiet --upgrade pip
	$(PY) -m pip install --quiet ruff jsonschema pyyaml

check: schemas kernel-test app-check
	$(VENV)/bin/ruff check evals scripts provision
	$(VENV)/bin/ruff format --check evals scripts provision

app-check:
	cd apps/ta-os && npm ci --no-audit --no-fund --silent && npm run lint && npm run typecheck && npm test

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
	cp solutions/ta_os/README.md solutions/README.ta_os.md
	pac solution unpack --zipfile solutions/TAOS.zip --folder solutions/ta_os --packagetype Unmanaged --allowDelete
	mv solutions/README.ta_os.md solutions/ta_os/README.md
	rm solutions/TAOS.zip

# A managed release of TA OS from the source environment, for another environment (docs/build/09-deploy.md).
# VERSION=1.0.N stamps the solution version first; each release needs a higher one than the target has.
release:
	$(if $(VERSION),pac solution online-version --solution-name TAOS --solution-version $(VERSION) --environment "$(ENV_URL)")
	mkdir -p dist
	pac solution export --name TAOS --path dist/TAOS_managed.zip --managed true --overwrite --environment "$(ENV_URL)"

# Import dist/TAOS_managed.zip into ENV_URL with its connections and app link filled in, then check it.
deploy:
	$(PY) scripts/deploy.py --env-url "$(ENV_URL)" $(if $(SETTINGS),--settings "$(SETTINGS)") $(if $(ACCOUNT),--account "$(ACCOUNT)") $(if $(CHECK),--check-only)

# One zip with the release, the deploy and its runbook, for a laptop without the repo (docs/build/10-deploy-on-a-laptop.md).
deploy-kit:
	$(PY) scripts/deploy_kit.py

# Solution checker on the unpacked source (needs `pac auth` to any environment in the tenant); fails on Critical or High.
solution-check:
	pac solution pack --zipfile solutions/TAOS.zip --folder solutions/ta_os --packagetype Unmanaged
	rm -rf solutions/checker && pac solution check --path solutions/TAOS.zip --outputDirectory solutions/checker --geo $(or $(GEO),Canada)
	$(PY) scripts/checker_gate.py solutions/checker
	rm -rf solutions/TAOS.zip solutions/checker

solution-push:
	pac solution pack --zipfile solutions/TAOS.zip --folder solutions/ta_os --packagetype Unmanaged
	pac solution import --path solutions/TAOS.zip --environment "$(ENV_URL)" --publish-changes
	rm solutions/TAOS.zip
