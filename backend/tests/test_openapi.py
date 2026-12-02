from backend.main import app

SCHEMA = app.openapi()


def operations():
    for path, methods in SCHEMA["paths"].items():
        for method, operation in methods.items():
            yield f"{method.upper()} {path}", operation


def body_schema(operation):
    ref = operation["requestBody"]["content"]["application/json"]["schema"]["$ref"]
    return SCHEMA["components"]["schemas"][ref.rsplit("/", 1)[-1]]


def test_every_operation_has_an_id_and_a_one_line_docstring():
    for name, operation in operations():
        assert operation.get("operationId"), name
        description = operation.get("description", "")
        assert description, name
        assert "\n" not in description, name


def test_every_input_is_required():
    for name, operation in operations():
        for parameter in operation.get("parameters", []):
            assert parameter["required"], f"{name} {parameter['name']}"
        if "requestBody" in operation:
            assert operation["requestBody"]["required"], name
            schema = body_schema(operation)
            assert set(schema["properties"]) == set(schema.get("required", [])), name
