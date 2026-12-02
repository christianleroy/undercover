"""The shapes of the UnderCover API's requests and responses."""

from typing import Annotated, Literal, Self

from pydantic import BaseModel, Field, model_validator

Status = Literal["waiting", "in_progress", "awaiting_sign_off", "decided"]
Outcome = Literal["approve", "decline", "refer"]
Money = Annotated[float, Field(ge=0)]


class StartClaim(BaseModel):
    thread_id: str


class NewStep(BaseModel):
    thread_id: str
    kind: Literal["tool", "message"]
    title: str
    detail: str


class Step(NewStep):
    step_id: int
    created_at: str


class NewDecision(BaseModel):
    outcome: Outcome
    payout: Money
    reason: str
    policy_section: str

    @model_validator(mode="after")
    def pays_only_on_approval(self) -> Self:
        if self.outcome != "approve" and self.payout > 0:
            raise ValueError("Only an approval has a payout")
        return self


class Decision(NewDecision):
    decided_at: str


class NewPayment(BaseModel):
    amount: Money


class SignOff(BaseModel):
    handler_id: str


class Payment(BaseModel):
    amount: float
    paid_at: str
    signed_off_by: str | None


class ClaimSummary(BaseModel):
    claim_id: str
    customer_name: str
    claim_type: str
    amount_claimed: float
    submitted_on: str
    summary: str
    status: Status
    outcome: Outcome | None
    payout: float | None


class ClaimItem(BaseModel):
    description: str
    category: str
    amount: float


class ClaimDocument(BaseModel):
    name: str
    type: str
    content: str


class Claim(BaseModel):
    claim_id: str
    policy_id: str
    customer_id: str
    customer_name: str
    claim_type: str
    submitted_on: str
    incident_date: str
    incident_location: str
    summary: str
    story: str
    items: list[ClaimItem]
    amount_claimed: float
    documents: list[ClaimDocument]
    status: Status
    thread_id: str | None
    decision: Decision | None
    payment: Payment | None


class Trip(BaseModel):
    destination: str
    departs_on: str
    returns_on: str
    trip_cost: float


class PlanLimits(BaseModel):
    name: str
    trip_cancellation_max: float
    trip_delay_waiting_hours: int
    trip_delay_max: float
    baggage_delay_waiting_hours: int
    baggage_delay_max: float
    baggage_max: float
    per_item_limit: float
    passport_max: float
    emergency_medical_max: float
    deductible: float


class Policy(BaseModel):
    policy_id: str
    customer_id: str
    plan: str
    plan_limits: PlanLimits
    add_ons: list[str]
    purchased_on: str
    sold_through: str
    trip: Trip
    travelers: list[str]
    status: str


class PreviousClaim(BaseModel):
    claim_id: str
    filed_on: str
    incident_date: str
    claim_type: str
    summary: str
    outcome: str
    amount_paid: float


class ClaimHistory(BaseModel):
    customer_id: str
    name: str
    customer_since: str
    previous_claims: list[PreviousClaim]


class Handler(BaseModel):
    handler_id: str
    name: str
    role: str


class PolicyWording(BaseModel):
    version: str
    wording: str


class Instructions(BaseModel):
    instructions: str
