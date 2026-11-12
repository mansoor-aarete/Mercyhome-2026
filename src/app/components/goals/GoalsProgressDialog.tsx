import { Calendar, Edit2, MessageSquare, Plus, Target, Trash2 } from "@/app/lib/lucide-icons";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Badge } from "../ui/badge";
import { DateInput } from "../ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { isoToMdy, mdyToIso, formatMdy } from "../../lib/dateFormat";
import { FieldLabel } from "../ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import type { GoalsPerson, GoalsProgressState } from "./useGoalsProgress";

// Goals & Progress modal ("Community care 001"), moved as-is from the Program
// Log (ProgramDetailViewDialogs). Used by the Program Log ("Youth Goals &
// Progress") and Community Care My Members ("Member Goals & Progress"); only
// the title, the person and the caller's goals state differ.

interface GoalsProgressDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The youth / member whose goals are shown (name appears in the header). */
  person: GoalsPerson | null;
  /** Close button: called after onOpenChange(false), e.g. to clear `person`. */
  onClose: () => void;
  title?: string;
  /** Goals data and handlers for this caller, from useGoalsProgress. */
  state: GoalsProgressState;
  /** Optional, additive: with no `person` yet, show a Members select (same
   *  field as Add Observation) and call onChooseMember with the pick. */
  memberChoices?: (GoalsPerson & { label?: string })[];
  onChooseMember?: (person: GoalsPerson) => void;
}

export function GoalsProgressDialog({
  open,
  onOpenChange,
  person,
  onClose,
  title = "Youth Goals & Progress",
  state,
  memberChoices,
  onChooseMember,
}: GoalsProgressDialogProps) {
  const {
    goals,
    showAddGoal,
    setShowAddGoal,
    newGoal,
    setNewGoal,
    editingGoalId,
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
  } = state;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
                <DialogTitle className="text-lg">{title}</DialogTitle>
                <DialogDescription style={{ color: 'var(--slds-g-color-text-weak)' }}>
                    View goal progress and milestones
                </DialogDescription>
            </DialogHeader>
            
            {/* Member picker before a member is chosen (same field as Add
                Observation); only when the caller passes memberChoices. */}
            {!person && memberChoices && (
                <div className="space-y-1.5 py-4">
                    <FieldLabel required htmlFor="goals-member">
                        Members
                    </FieldLabel>
                    <Select
                        onValueChange={(v) => {
                            const m = memberChoices.find((c) => String(c.id) === v);
                            if (m) onChooseMember?.({ id: m.id, name: m.name });
                        }}
                    >
                        <SelectTrigger id="goals-member" surface="base">
                            <SelectValue placeholder="Please Select" />
                        </SelectTrigger>
                        <SelectContent className="max-h-[260px]">
                            {memberChoices.map((m) => (
                                <SelectItem key={m.id} value={String(m.id)}>
                                    {m.label ?? m.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            {person && (() => {
                return (
                    <div className="space-y-5 py-4">
                        {/* Header Section - Combined Youth Profile & Progress */}
                        <div 
                            className="rounded-lg p-6"
                            style={{
                                backgroundColor: 'var(--slds-g-color-background-base)',
                                border: '1px solid var(--slds-g-color-border-base-1)'
                            }}
                        >
                            <div className="mb-4">
                                <div className="flex items-center justify-between gap-6 mb-3">
                                    <div className="flex items-stretch gap-3 flex-1">
                                        <div className="flex items-center" style={{ color: '#145F33' }}>
                                            <Target className="w-10 h-10" strokeWidth={1.5} />
                                        </div>
                                        <div className="flex flex-col justify-center">
                                            <h3 className="text-[16px] font-semibold text-[#080707]">Treatment Goals</h3>
                                            <p className="text-[13px] text-[#706e6b] mt-0.5">{person.name}</p>
                                        </div>
                                    </div>
                                    
                                    <Button
                                        onClick={() => {
                                            setNewGoal({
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
                                                parentId: null,
                                                progress: 0,
                                                description: "",
                                                enrollee: person.name,
                                                youthNotes: "",
                                                enrolleeCount: 1
                                            });
                                            setShowAddGoal(showAddGoal === 'top' ? null : 'top');
                                        }}
                                        className="h-9 px-4 rounded-full text-[13px] font-medium"
                                        style={{
                                            backgroundColor: '#145F33',
                                            color: 'white'
                                        }}
                                    >
                                        <Plus className="w-4 h-4 mr-1.5" />
                                        New Goal
                                    </Button>
                                </div>
                                
                                {/* Overall Progress Stats - Horizontal Bar */}
                                <div className="flex items-center gap-4">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-3 mb-1">
                                            <span className="text-[13px] font-semibold text-[#145F33]">
                                                {calculateOverallProgress()}%
                                            </span>
                                            <span className="text-[11px] text-[#706e6b]">
                                                {goals.filter(g => g.parentId === null && g.progress === 100).length}/{goals.filter(g => g.parentId === null).length} Complete
                                            </span>
                                        </div>
                                        <div 
                                            className="h-2 rounded-full overflow-hidden"
                                            style={{ backgroundColor: 'var(--slds-g-color-border-base-1)' }}
                                        >
                                            <div 
                                                className="h-full rounded-full transition-all duration-300"
                                                style={{
                                                    width: `${calculateOverallProgress()}%`,
                                                    backgroundColor: '#145F33'
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Add Goal Form */}
                        {showAddGoal === 'top' && (
                            <div 
                              className="p-5 rounded"
                              style={{
                                backgroundColor: 'var(--slds-g-color-background-alt)',
                                border: '1px solid var(--slds-g-color-border-base-1)'
                              }}
                            >
                                <div className="space-y-4">
                                    {/* Goal Title */}
                                    <div className="space-y-1.5">
                                        <Label className="text-[11px] font-semibold text-[#080707]">Goal Title *</Label>
                                        <Input
                                            value={newGoal.goal}
                                            onChange={(e) => setNewGoal({...newGoal, goal: e.target.value})}
                                            className="h-9 text-[13px] rounded"
                                            style={{
                                                backgroundColor: 'var(--slds-g-color-background-base)',
                                                borderColor: 'var(--slds-g-color-border-base-1)'
                                            }}
                                            placeholder="Enter goal title"
                                        />
                                    </div>

                                    {/* Goal Description */}
                                    <div className="space-y-1.5">
                                        <Label className="text-[11px] font-semibold text-[#080707]">Goal Description *</Label>
                                        <Textarea
                                            value={newGoal.goalText}
                                            onChange={(e) => setNewGoal({...newGoal, goalText: e.target.value})}
                                            className="min-h-[80px] text-[13px] rounded resize-none"
                                            style={{
                                                backgroundColor: 'var(--slds-g-color-background-base)',
                                                borderColor: 'var(--slds-g-color-border-base-1)'
                                            }}
                                            placeholder="Enter detailed goal description..."
                                        />
                                    </div>

                                    {/* Category and Target Date Row */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <Label className="text-[11px] font-semibold text-[#080707]">Category</Label>
                                            <Input
                                                value={newGoal.category}
                                                onChange={(e) => setNewGoal({...newGoal, category: e.target.value})}
                                                className="h-9 text-[13px] rounded"
                                                style={{
                                                    backgroundColor: 'var(--slds-g-color-background-base)',
                                                    borderColor: 'var(--slds-g-color-border-base-1)'
                                                }}
                                                placeholder="e.g., Education, Clinical, Family"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-[11px] font-semibold text-[#080707]">Target Date *</Label>
                                            <DateInput
value={isoToMdy(newGoal.targetDate)}
                                                onChange={(v) => ((e) => setNewGoal({...newGoal, targetDate: e.target.value}))({ target: { value: mdyToIso(v) } })}
                                                className="h-9 text-[13px] rounded"
                                                style={{
                                                    backgroundColor: 'var(--slds-g-color-background-base)',
                                                    borderColor: 'var(--slds-g-color-border-base-1)'
                                                }}
                                            />
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex justify-end gap-2 pt-4" style={{ borderTop: '1px solid var(--slds-g-color-border-base-1)' }}>
                                        <Button
                                            onClick={() => {
                                                setShowAddGoal(null);
                                                setNewGoal({ 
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
                                                    parentId: null, 
                                                    progress: 0, 
                                                    description: "",
                                                    enrollee: person.name,
                                                    youthNotes: "",
                                                    enrolleeCount: 1
                                                });
                                            }}
                                            className="h-9 px-4 rounded-full text-[13px] font-medium"
                                            style={{
                                                backgroundColor: 'transparent',
                                                color: '#706e6b',
                                                border: '1px solid var(--slds-g-color-border-base-1)'
                                            }}
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            onClick={handleAddGoal}
                                            disabled={!newGoal.goal || !newGoal.targetDate}
                                            className="h-9 px-4 rounded-full text-[13px] font-medium"
                                            style={{
                                                backgroundColor: '#145F33',
                                                color: 'white',
                                                opacity: (!newGoal.goal || !newGoal.targetDate) ? 0.5 : 1
                                            }}
                                        >
                                            Add Goal
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Goals List */}
                        <div className="space-y-4">
                            {goals.length === 0 && !showAddGoal && (
                                <div className="text-center py-8" style={{ color: 'var(--slds-g-color-text-weak)' }}>
                                    <Target className="w-12 h-12 mx-auto mb-2 opacity-40" />
                                    <p className="text-sm">No goals added yet. Click "New Goal" to get started.</p>
                                </div>
                            )}
                            
                            {goals.filter(g => g.parentId === null).map((goal: any) => (
                                <div 
                                    key={goal.id}
                                    className="border rounded-lg p-4 space-y-3"
                                    style={{ 
                                        border: '1px solid var(--slds-g-color-border-base-1)',
                                        backgroundColor: 'var(--slds-g-color-background-base)'
                                    }}
                                >
                                    {/* Goal Header */}
                                    {editingGoalId === goal.id ? (
                                        <div className="space-y-4">
                                            <div className="space-y-1.5">
                                                <Label className="text-[11px] font-semibold text-[#080707]">Goal Title *</Label>
                                                <Input
                                                    value={editGoalData.goal}
                                                    onChange={(e) => setEditGoalData({...editGoalData, goal: e.target.value})}
                                                    className="h-9 text-[13px] rounded"
                                                    style={{
                                                        backgroundColor: 'var(--slds-g-color-background-base)',
                                                        borderColor: 'var(--slds-g-color-border-base-1)'
                                                    }}
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-[11px] font-semibold text-[#080707]">Category</Label>
                                                <Input
                                                    value={editGoalData.category}
                                                    onChange={(e) => setEditGoalData({...editGoalData, category: e.target.value})}
                                                    className="h-9 text-[13px] rounded"
                                                    style={{
                                                        backgroundColor: 'var(--slds-g-color-background-base)',
                                                        borderColor: 'var(--slds-g-color-border-base-1)'
                                                    }}
                                                />
                                            </div>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="space-y-1.5">
                                                    <Label className="text-[11px] font-semibold text-[#080707]">Target Date</Label>
                                                    <DateInput
value={isoToMdy(editGoalData.targetDate)}
                                                        onChange={(v) => ((e) => setEditGoalData({...editGoalData, targetDate: e.target.value}))({ target: { value: mdyToIso(v) } })}
                                                        className="h-9 text-[13px] rounded"
                                                        style={{
                                                            backgroundColor: 'var(--slds-g-color-background-base)',
                                                            borderColor: 'var(--slds-g-color-border-base-1)'
                                                        }}
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label className="text-[11px] font-semibold text-[#080707]">Progress (%)</Label>
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        value={editGoalData.progress}
                                                        onChange={(e) => setEditGoalData({...editGoalData, progress: parseInt(e.target.value) || 0})}
                                                        className="h-9 text-[13px] rounded"
                                                        style={{
                                                            backgroundColor: 'var(--slds-g-color-background-base)',
                                                            borderColor: 'var(--slds-g-color-border-base-1)'
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                            <div className="flex justify-end gap-2 pt-3" style={{ borderTop: '1px solid var(--slds-g-color-border-base-1)' }}>
                                                <Button
                                                    onClick={handleCancelEditGoal}
                                                    className="h-8 px-3 rounded-full text-[13px]"
                                                    style={{
                                                        backgroundColor: 'transparent',
                                                        color: '#706e6b',
                                                        border: '1px solid var(--slds-g-color-border-base-1)'
                                                    }}
                                                >
                                                    Cancel
                                                </Button>
                                                <Button
                                                    onClick={handleSaveGoal}
                                                    className="h-8 px-3 rounded-full text-[13px]"
                                                    style={{
                                                        backgroundColor: '#145F33',
                                                        color: 'white'
                                                    }}
                                                >
                                                    Save
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <h4 className="font-semibold" style={{ color: 'var(--slds-g-color-text-default)' }}>
                                                            {goal.goal}
                                                        </h4>
                                                        <Badge 
                                                            className="text-[10px] px-2 py-0.5"
                                                            style={{
                                                                backgroundColor: goal.progress === 100 ? '#E6F4EA' : goal.progress >= 50 ? '#E8F5E9' : '#FEF7E0',
                                                                color: goal.progress === 100 ? '#0B8043' : goal.progress >= 50 ? '#145F33' : '#705E2E',
                                                                border: 'none'
                                                            }}
                                                        >
                                                            {goal.progress === 100 ? 'Achieved' : goal.progress >= 50 ? 'On Track' : 'In Progress'}
                                                        </Badge>
                                                    </div>
                                                    {goal.category && (
                                                        <p className="text-xs mb-1" style={{ color: 'var(--slds-g-color-text-weak)' }}>
                                                            {goal.category}
                                                        </p>
                                                    )}
                                                    {goal.goalText && (
                                                        <p className="text-sm" style={{ color: 'var(--slds-g-color-text-default)' }}>
                                                            {goal.goalText}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <div className="text-right mr-2">
                                                        <div className="text-xl font-bold" style={{ color: '#145F33' }}>
                                                            {goal.progress}%
                                                        </div>
                                                        <div className="text-[10px]" style={{ color: 'var(--slds-g-color-text-weak)' }}>
                                                            Complete
                                                        </div>
                                                    </div>
                                                    <Button
                                                        onClick={() => handleEditGoal(goal.id)}
                                                        className="h-7 w-7 p-0 rounded-full"
                                                        style={{
                                                            backgroundColor: 'transparent',
                                                            border: '1px solid var(--slds-g-color-border-base-1)'
                                                        }}
                                                    >
                                                        <Edit2 className="h-3.5 w-3.5" style={{ color: 'var(--slds-g-color-text-weak)' }} />
                                                    </Button>
                                                    <Button
                                                        onClick={() => handleDeleteGoal(goal.id)}
                                                        className="h-7 w-7 p-0 rounded-full"
                                                        style={{
                                                            backgroundColor: 'transparent',
                                                            border: '1px solid var(--slds-g-color-border-base-1)'
                                                        }}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" style={{ color: '#BA0517' }} />
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Progress Bar */}
                                            <div className="h-2 rounded-full" style={{ backgroundColor: 'var(--slds-g-color-border-base-1)' }}>
                                                <div 
                                                    className="h-full rounded-full transition-all"
                                                    style={{ 
                                                        width: `${goal.progress}%`,
                                                        backgroundColor: '#145F33'
                                                    }}
                                                />
                                            </div>

                                            {/* Target Date */}
                                            {goal.targetDate && (
                                                <div className="flex items-center gap-2">
                                                    <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--slds-g-color-text-weak)' }} />
                                                    <span className="text-xs" style={{ color: 'var(--slds-g-color-text-weak)' }}>
                                                        Target Date: {formatMdy(new Date(goal.targetDate))}
                                                    </span>
                                                </div>
                                            )}

                                            {/* Comments Section */}
                                            <div className="pt-3" style={{ borderTop: '1px solid var(--slds-g-color-border-base-1)' }}>
                                                <div className="flex items-center justify-between mb-2">
                                                    <div className="flex items-center gap-2">
                                                        <MessageSquare className="h-3.5 w-3.5" style={{ color: 'var(--slds-g-color-text-weak)' }} />
                                                        <span className="text-xs font-semibold" style={{ color: 'var(--slds-g-color-text-default)' }}>
                                                            Comments ({goal.comments?.length || 0})
                                                        </span>
                                                    </div>
                                                    <Button
                                                        onClick={() => setShowCommentForm(showCommentForm === goal.id ? null : goal.id)}
                                                        className="h-7 px-2 rounded-full text-[11px]"
                                                        style={{
                                                            backgroundColor: 'transparent',
                                                            color: '#145F33',
                                                            border: '1px solid #145F33'
                                                        }}
                                                    >
                                                        <Plus className="w-3 h-3 mr-1" />
                                                        Add Comment
                                                    </Button>
                                                </div>

                                                {showCommentForm === goal.id && (
                                                    <div className="mb-3 space-y-2">
                                                        <Textarea
                                                            value={newComment}
                                                            onChange={(e) => setNewComment(e.target.value)}
                                                            placeholder="Add a comment..."
                                                            className="text-[13px] rounded min-h-[60px] resize-none"
                                                            style={{
                                                                backgroundColor: 'var(--slds-g-color-background-base)',
                                                                borderColor: 'var(--slds-g-color-border-base-1)'
                                                            }}
                                                        />
                                                        <div className="flex justify-end gap-2">
                                                            <Button
                                                                onClick={() => {
                                                                    setShowCommentForm(null);
                                                                    setNewComment("");
                                                                }}
                                                                className="h-7 px-3 rounded-full text-[11px]"
                                                                style={{
                                                                    backgroundColor: 'transparent',
                                                                    color: '#706e6b',
                                                                    border: '1px solid var(--slds-g-color-border-base-1)'
                                                                }}
                                                            >
                                                                Cancel
                                                            </Button>
                                                            <Button
                                                                onClick={() => handleAddComment(goal.id)}
                                                                disabled={!newComment.trim()}
                                                                className="h-7 px-3 rounded-full text-[11px]"
                                                                style={{
                                                                    backgroundColor: '#145F33',
                                                                    color: 'white',
                                                                    opacity: !newComment.trim() ? 0.5 : 1
                                                                }}
                                                            >
                                                                Post
                                                            </Button>
                                                        </div>
                                                    </div>
                                                )}

                                                {goal.comments && goal.comments.length > 0 && (
                                                    <div className="space-y-2">
                                                        {goal.comments.map((comment: any) => (
                                                            <div key={comment.id} className="text-sm p-2 rounded" style={{ backgroundColor: 'var(--slds-g-color-background-alt)' }}>
                                                                <div className="flex items-center justify-between mb-1">
                                                                    <span className="text-xs font-semibold" style={{ color: 'var(--slds-g-color-text-default)' }}>
                                                                        {comment.author}
                                                                    </span>
                                                                    <span className="text-[10px]" style={{ color: 'var(--slds-g-color-text-weak)' }}>
                                                                        {comment.date} at {comment.time}
                                                                    </span>
                                                                </div>
                                                                <p className="text-xs" style={{ color: 'var(--slds-g-color-text-default)' }}>
                                                                    {comment.text}
                                                                </p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                );
            })()}
            
            <DialogFooter>
                <Button 
                    type="button" 
                    variant="outline" 
                    className="rounded-full"
                    onClick={() => {
                        onOpenChange(false);
                        onClose();
                    }}
                    style={{
                        border: '1px solid var(--slds-g-color-border-base-1)',
                        backgroundColor: 'var(--slds-g-color-background-base)'
                    }}
                >
                    Close
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
  );
}
