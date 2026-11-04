# Schemas

One JSON schema per prompt output (paste verbatim into the flow's Parse JSON step) and one for the Adaptive Card action payload. `scripts/validate_schemas.py` checks that every file here is a valid schema and that every card in `cards/` carries the payload keys.
