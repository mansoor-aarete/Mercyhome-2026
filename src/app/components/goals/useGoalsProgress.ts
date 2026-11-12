import { useEffect, useState } from "react";
import { formatMdy } from "../../lib/dateFormat";

// Goals & Progress state + handlers, shared by the Program Log "Youth Goals &
// Progress" modal and Community Care My Members ("Community care 001").
// Moved as-is from ProgramDetailView: goals are kept per person id, and each
// caller passes its own initial data, so different callers never share goals.

export interface GoalsPerson {
  id: number;
  name: string;
}

const EMPTY_NEW_GOAL = {
  goal: "",
  goalText: "",
  relatedPTPStatement: "",
  reasonForGoal: "",
  pointPersonName: "",
  outcomeDomain: "",
  startDate: "",
  targetDuration: "",
  targetEndDate: "",
  endDate: "",
  goalPercentage: "",
  targetDate: "",
  category: "",
  parentId: null as number | null,
  progress: 0,
  description: "",
  enrollee: "",
  youthNotes: "",
  enrolleeCount: 0,
};

const EMPTY_EDIT_GOAL = {
  goal: "",
  goalText: "",
  relatedPTPStatement: "",
  reasonForGoal: "",
  pointPersonName: "",
  outcomeDomain: "",
  startDate: "",
  targetDuration: "",
  targetEndDate: "",
  endDate: "",
  targetDate: "",
  category: "",
  progress: 0,
  description: "",
  enrollee: "",
  youthNotes: "",
  parentId: null as number | null,
};

export function useGoalsProgress<P extends GoalsPerson>(
  initialGoalsByPerson: Record<number, any[]>,
) {
  // Person-specific goals data structure
  const [goalsData, setGoalsData] =
    useState<Record<number, any[]>>(initialGoalsByPerson);

  // Goals state management
  const [viewingPerson, setViewingPerson] = useState<P | null>(null);
  const [open, setOpen] = useState(false);
  const [goals, setGoals] = useState<any[]>([]);
  const [showAddGoal, setShowAddGoal] = useState<
    "top" | "child" | null
  >(null);
  const [newGoal, setNewGoal] = useState(EMPTY_NEW_GOAL);
  const [editingGoalId, setEditingGoalId] = useState<number | null>(
    null,
  );
  const [editGoalData, setEditGoalData] = useState(EMPTY_EDIT_GOAL);
  const [showCommentForm, setShowCommentForm] = useState<
    number | null
  >(null);
  const [newComment, setNewComment] = useState("");

  // Load person-specific goals when dialog opens
  useEffect(() => {
    if (viewingPerson) {
      const personGoals = goalsData[viewingPerson.id] || [];
      setGoals(personGoals);
    }
  }, [viewingPerson]);

  // Goal handler functions
  const calculateOverallProgress = () => {
    const parentGoals = goals.filter((g) => g.parentId === null);
    if (parentGoals.length === 0) return 0;
    const totalProgress = parentGoals.reduce(
      (sum, goal) => sum + goal.progress,
      0,
    );
    return Math.round(totalProgress / parentGoals.length);
  };

  const handleDeleteGoal = (id: number) => {
    if (!viewingPerson) return;
    const goal = goals.find((g) => g.id === id);
    const updatedGoals =
      goal && goal.parentId === null
        ? goals.filter((g) => g.id !== id && g.parentId !== id)
        : goals.filter((g) => g.id !== id);

    setGoals(updatedGoals);
    setGoalsData({
      ...goalsData,
      [viewingPerson.id]: updatedGoals,
    });
  };

  const handleEditGoal = (id: number) => {
    const goal = goals.find((g) => g.id === id);
    if (goal) {
      setEditingGoalId(id);
      setEditGoalData({
        goal: goal.goal,
        goalText: goal.goalText || "",
        relatedPTPStatement: goal.relatedPTPStatement || "",
        reasonForGoal: goal.reasonForGoal || "",
        pointPersonName: goal.pointPersonName || "",
        outcomeDomain: goal.outcomeDomain || "",
        startDate: goal.startDate || "",
        targetDuration: goal.targetDuration || "",
        targetEndDate: goal.targetEndDate || "",
        endDate: goal.endDate || "",
        targetDate: goal.targetDate,
        category: goal.category,
        progress: goal.progress,
        description: goal.description || "",
        enrollee: goal.enrollee || "",
        youthNotes: goal.youthNotes || "",
        parentId: goal.parentId,
      });
    }
  };

  const handleSaveGoal = () => {
    if (!editGoalData.goal || !editGoalData.targetDate || !viewingPerson)
      return;

    const updatedGoals = goals.map((g) => {
      if (g.id === editingGoalId) {
        return {
          ...g,
          goal: editGoalData.goal,
          goalText: editGoalData.goalText,
          relatedPTPStatement: editGoalData.relatedPTPStatement,
          reasonForGoal: editGoalData.reasonForGoal,
          pointPersonName: editGoalData.pointPersonName,
          outcomeDomain: editGoalData.outcomeDomain,
          startDate: editGoalData.startDate,
          targetDuration: editGoalData.targetDuration,
          targetEndDate: editGoalData.targetEndDate,
          endDate: editGoalData.endDate,
          targetDate: editGoalData.targetDate,
          category: editGoalData.category,
          progress: editGoalData.progress,
          description: editGoalData.description,
          enrollee: editGoalData.enrollee,
          youthNotes: editGoalData.youthNotes,
          status: "Active",
        };
      }
      return g;
    });

    setGoals(updatedGoals);
    setGoalsData({
      ...goalsData,
      [viewingPerson.id]: updatedGoals,
    });
    setEditingGoalId(null);
    setEditGoalData(EMPTY_EDIT_GOAL);
  };

  const handleCancelEditGoal = () => {
    setEditingGoalId(null);
    setEditGoalData(EMPTY_EDIT_GOAL);
  };

  const handleAddGoal = () => {
    if (!newGoal.goal || !newGoal.targetDate || !viewingPerson) return;

    // Generate new ID across all of this caller's goals
    const allGoalIds = Object.values(goalsData)
      .flat()
      .map((g) => g.id);
    const newId =
      allGoalIds.length > 0 ? Math.max(...allGoalIds) + 1 : 1;

    const goalToAdd = {
      ...newGoal,
      id: newId,
      status: "Active",
      comments: [],
    };

    const updatedGoals = [...goals, goalToAdd];
    setGoals(updatedGoals);
    setGoalsData({
      ...goalsData,
      [viewingPerson.id]: updatedGoals,
    });
    setNewGoal({
      ...EMPTY_NEW_GOAL,
      enrollee: viewingPerson?.name || "",
    });
    setShowAddGoal(null);
  };

  const handleAddComment = (goalId: number) => {
    if (!newComment.trim() || !viewingPerson) return;

    const updatedGoals = goals.map((g) => {
      if (g.id === goalId) {
        const comments = g.comments || [];
        return {
          ...g,
          comments: [
            ...comments,
            {
              id: comments.length + 1,
              author: "Staff User",
              date: formatMdy(new Date()),
              time: new Date().toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
              }),
              text: newComment,
            },
          ],
        };
      }
      return g;
    });

    setGoals(updatedGoals);
    setGoalsData({
      ...goalsData,
      [viewingPerson.id]: updatedGoals,
    });
    setNewComment("");
    setShowCommentForm(null);
  };

  /** Opens the dialog for one person (was handleViewGoals). */
  const openGoals = (person: P) => {
    setViewingPerson(person);
    setOpen(true);
  };

  /** Opens the dialog for one person with the Add Goal form open — the same
   *  state the dialog's own "New Goal" button sets (Community care 001). */
  const openGoalsWithAdd = (person: P) => {
    setNewGoal({ ...EMPTY_NEW_GOAL, enrollee: person.name, enrolleeCount: 1 });
    setShowAddGoal("top");
    setViewingPerson(person);
    setOpen(true);
  };

  return {
    goalsData,
    setGoalsData,
    viewingPerson,
    setViewingPerson,
    open,
    setOpen,
    goals,
    setGoals,
    showAddGoal,
    setShowAddGoal,
    newGoal,
    setNewGoal,
    editingGoalId,
    setEditingGoalId,
    editGoalData,
    setEditGoalData,
    showCommentForm,
    setShowCommentForm,
    newComment,
    setNewComment,
    calculateOverallProgress,
    handleDeleteGoal,
    handleEditGoal,
    handleSaveGoal,
    handleCancelEditGoal,
    handleAddGoal,
    handleAddComment,
    openGoals,
    openGoalsWithAdd,
  };
}

export type GoalsProgressState = ReturnType<typeof useGoalsProgress>;
