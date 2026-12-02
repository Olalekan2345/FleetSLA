def test_contract_deploys_with_empty_state(flow):
    assert flow.c.get_counts() == {"slas": 0, "shipments": 0}
