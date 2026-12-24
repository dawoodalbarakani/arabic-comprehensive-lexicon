from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SenseRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    position: int
    definition: str
    domain: str | None = None


class EntrySummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    public_id: str
    lemma: str
    status: str
    version: int


class EntryRead(EntrySummary):
    senses: list[SenseRead] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class SearchResponse(BaseModel):
    query: str
    count: int
    items: list[EntrySummary]
