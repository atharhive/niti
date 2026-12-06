# Niti — developer entrypoints
# Heavy work (Ollama, builds, vision rehearsal) happens on the laptop, not the CI/VPS.

PY_DIR := services/agent

.PHONY: help install test lint typecheck dev rehearse eval clean

help:
	@echo "install     - create the Python venv and install dev deps (light core only)"
	@echo "test        - run the Python unit + integration suite (fast, mocked, no model)"
	@echo "coverage    - run tests with coverage report"
	@echo "lint        - ruff check + format check"
	@echo "typecheck   - mypy --strict over the niti package"
	@echo "samples     - regenerate synthetic sample clients into data/samples"
	@echo "dev         - run the FastAPI sidecar locally (laptop)"
	@echo "eval        - run the evaluation harness (laptop, needs Ollama)"
	@echo "rehearse    - run the vision-mode rehearsal (laptop, needs Ollama + Tally)"

install:
	cd $(PY_DIR) && uv sync --extra dev

test:
	cd $(PY_DIR) && uv run pytest -q

coverage:
	cd $(PY_DIR) && uv run pytest -q --cov=niti --cov-report=term-missing --cov-fail-under=85

lint:
	cd $(PY_DIR) && uv run ruff check . && uv run ruff format --check .

typecheck:
	cd $(PY_DIR) && uv run mypy niti

samples:
	cd $(PY_DIR) && uv run python ../../scripts/generate_synthetic_clients.py --out ../../data/samples

dev:
	cd $(PY_DIR) && uv run uvicorn niti.api.app:build_default_app --factory --reload --host 127.0.0.1 --port 8642

eval:
	cd $(PY_DIR) && uv run python ../../eval/run_eval.py

rehearse:
	cd $(PY_DIR) && uv run python ../../scripts/rehearsal_runner.py --runs 10

clean:
	find $(PY_DIR) -type d -name __pycache__ -prune -exec rm -rf {} + ; \
	rm -rf $(PY_DIR)/.pytest_cache $(PY_DIR)/.mypy_cache $(PY_DIR)/.ruff_cache
