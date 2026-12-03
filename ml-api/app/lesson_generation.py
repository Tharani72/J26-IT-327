from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class LessonHistoryEntry:
    title: str
    gesture_accuracy: float
    incorrect_attempts: int
    completion_rate: float


@dataclass(frozen=True)
class LearnerProgressContext:
    gesture_accuracy: float
    correct_attempts: int
    incorrect_attempts: int
    frequently_mistaken_signs: tuple[str, ...]
    average_response_time_seconds: float
    completed_lesson_count: int
    lesson_history: tuple[LessonHistoryEntry, ...]
    predicted_progress: float | None


@dataclass(frozen=True)
class GeneratedLesson:
    title: str
    recommendation_reason: str
    vocabulary: tuple[str, ...]
    learning_steps: tuple[str, ...]
    practice_activities: tuple[str, ...]


class LessonGenerationProvider(Protocol):
    async def generate_lessons(
        self,
        student_code: str,
        progress: LearnerProgressContext,
    ) -> tuple[GeneratedLesson, ...]:
        """Generate lessons from validated learner progress without persisting them."""
        ...
