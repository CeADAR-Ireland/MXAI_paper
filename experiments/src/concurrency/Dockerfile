# MXAI concurrency/load-testing tool.
#
# Lighter than the benchmark harness image -- just aiohttp + numpy/pandas/
# matplotlib, all confirmed installing from prebuilt wheels on this
# platform (see build log / README.docker.md).
#
# Like the benchmark image, this is a tool you run once per test, not a
# service -- no EXPOSEd port, no long-running process baked in.

FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY *.py ./

RUN mkdir -p /app/output

# No ENTRYPOINT/CMD -- see README.docker.md for the actual `docker run`
# invocations (concurrency_test.py needs --url/--payload_file/etc as
# explicit flags every time).
