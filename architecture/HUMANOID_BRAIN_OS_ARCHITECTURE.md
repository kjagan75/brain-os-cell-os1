# BRAIN-OS — Humanoid Robotics Application Architecture and Roadmap

**Status:** Proposed target architecture; implementation has not yet demonstrated humanoid-robot capability.  
**Date:** 2026-12-06  
**Repository branch:** `e004-1g-fair-comparison`  
**Purpose:** Specify humanoid robotics as one application of the application-neutral BRAIN-OS intelligence core. This document does not define or constrain the master BRAIN-OS architecture; see [BRAIN_OS_AGI_ARCHITECTURE.md](BRAIN_OS_AGI_ARCHITECTURE.md) for the general cognitive, generative, Quick BRAIN and cluster architecture.

## 1. Vision and design principle

BRAIN-OS is the robot's cognitive brain, not its complete body or low-level motor controller. It should perceive, understand, remember, reason, learn, plan and coordinate actions. A separate deterministic robotics-control layer must handle real-time motion, balance, actuator limits and emergency stops.

The system must be developed in simulation and tested incrementally before it is allowed to control physical hardware. No language model, graph engine or neural-activation mechanism may bypass safety controllers.

## 2. System architecture

### A. Physical body and sensors
- Sensors: RGB/stereo/depth cameras, microphones, IMU, joint encoders, force/torque sensing, tactile sensors and battery/temperature telemetry.
- Actuators: joint motors, grippers/hands and any mobile base.
- Hardware abstraction: calibrated units, timestamps, coordinate frames, health state and device identity.
- Sensor data must carry timestamps, coordinate frames, confidence and provenance.

### B. Real-time robotics control and safety (independent safety boundary)
- Motor/actuator control loops, joint limits, torque/velocity limits, balance stabilisation and emergency stop.
- Collision and contact constraints, watchdogs, communication-loss behaviour and safe shutdown.
- The safety controller has final authority to reject, limit or stop any requested action.
- Cognitive planning is not a real-time motor loop. It sends bounded, typed action goals to the robotics layer.
- Initial physical tests must be supervised, low-speed, low-force and conducted in a controlled environment.

### C. Robotics middleware and world interface
- Use ROS 2 as the initial integration candidate for sensor, actuator and robot-component messaging, with a simulator and hardware abstraction.
- Define stable message contracts for observations, coordinate transforms, robot state, action goals, action feedback and safety events.
- Keep BRAIN-OS core independent of any one robot vendor or humanoid platform.
- Use simulation first; add hardware-in-the-loop only after simulation contracts and safety tests pass.

### D. BRAIN-OS cognitive core
1. Perception: fuse vision, audio, touch, proprioception and other sensor streams.
2. Representation: objects, people, places, events, spatial maps, time, actions and uncertainty.
3. Knowledge memory: semantic relationships, episodic experiences, procedural skills and provenance.
4. Working memory: short-lived context, current goals, active objects and task state.
5. Parallel and cascading activation: multiple specialised groups activate concurrently within a wave and propagate to later waves.
6. Competition and inhibition: resolve conflicting interpretations, goals and action candidates.
7. Reasoning and planning: causal inference, task decomposition, prediction, constraint checking and recovery planning.
8. Learning: update representations and skills from verified outcomes, with versioning, replay and rollback.
9. Language and interaction: speech/text understanding, multilingual communication and grounded dialogue.
10. Self-monitoring: confidence, uncertainty, resource state, failure detection and requests for human help.

### E. Action intelligence
- Convert goals into typed, bounded task plans.
- Use specialist skills such as navigation, reaching, grasping, manipulation and human interaction.
- Check preconditions, constraints and safety permissions before dispatch.
- Monitor feedback; stop, retry, re-plan or ask for help when the world differs from expectation.
- Distinguish a proposed action from an executed and verified action.

### F. Specialist engines
The cognitive core can call replaceable specialist systems: computer vision, speech recognition/synthesis, mapping/localisation, motion planning, grasp planning, physics simulation, scientific solvers and domain-specific models. Specialist systems provide capabilities; BRAIN-OS coordinates them and evaluates their outputs. An LLM may assist language and hypothesis generation, but must not be the sole source of truth or safety authority.

### G. Data, compute and observability
- Persistent structured memory: begin with the current SQLite/graph abstraction evaluation; choose a backend only after E004.1G cache and correctness gates pass.
- Large media and sensor recordings: object/file storage with metadata and retention controls.
- Time-series telemetry: timestamped, queryable sensor, action and health data.
- Runtime state: bounded in-memory working memory and activation state.
- Node.js/TypeScript: orchestration, typed contracts, event coordination and activation scheduler.
- Python: perception/model integration, robotics/scientific libraries, experiments and evaluation.
- ROS 2 / DDS: candidate robotics communications layer.
- GPU/accelerators: optional for perception and model inference; hard real-time safety must not depend on GPU availability.
- Record experiment IDs, software/model versions, input provenance, action traces, safety interventions and measured outcomes.

## 3. Core operating loop

1. Observe: acquire timestamped sensor observations and robot state.
2. Interpret: detect objects/events and estimate spatial state with uncertainty.
3. Activate: concurrently activate relevant memory, perception, goal and skill groups.
4. Reason: combine evidence across activation waves; generate and compare hypotheses/plans.
5. Validate: check preconditions, confidence, physical constraints and safety policy.
6. Act: submit a bounded action goal to the independent robotics controller.
7. Monitor: compare expected and observed outcomes; stop or recover on deviation.
8. Learn: store verified experience and update skills/knowledge under controlled evaluation.

The loop is continuous, but safety-critical control remains separate and faster than the cognitive planning cycle.

## 4. Development roadmap and gates

The sequence below is a target plan, not a claim that these capabilities already exist.

| Stage | Work package | Main deliverable | Exit evidence |
|---|---|---|---|
| 0 | E004.1G closure | Correct graph abstraction summaries and dependency-aware cache | Both adapters pass parity, mutation and zero-stale-read tests; CI green |
| 1 | E004.2 | Parallel and cascading activation engine | Deterministic simultaneous activation per wave, cross-group cascades, traceable results and repeatable tests |
| 2 | E005 | Cognitive reasoning and task planning | Solve unseen toy tasks by decomposing goals, combining evidence and checking constraints without relying on a prewritten answer |
| 3 | E006 | Grounded perception and spatial world model | Simulated objects, poses, coordinate frames and uncertainty are represented and updated correctly |
| 4 | E007 | Language and multimodal interaction | Speech/text instructions map to grounded goals; multilingual input/output tested separately |
| 5 | E008 | Learning, episodic memory and skill acquisition | System improves on controlled tasks; retains verified experience; detects regressions and supports rollback |
| 6 | E009 | Robotics abstraction and ROS 2 integration | Simulated robot state, sensor messages and typed action goals flow through stable interfaces |
| 7 | E010 | Simulation-based humanoid skills | Navigation, reaching, grasping and simple manipulation succeed across varied simulated scenes |
| 8 | E011 | Safety and hardware-in-the-loop | Independent safety controller, fault injection, emergency-stop tests and supervised low-risk hardware trials |
| 9 | E012 | Integrated humanoid demonstrator | Robot completes multi-step household/lab tasks with perception, planning, action feedback and recovery |

### First demonstration targets
- Stage 1: activate several knowledge/skill groups concurrently and cascade evidence across waves.
- Stage 2: solve a small novel task using decomposition and constraint checking.
- Stage 3: identify and locate simulated objects in a room and maintain a changing spatial map.
- Stage 6–7: in simulation, receive "pick up the red cup", locate it, plan a safe reach, grasp it and verify success.
- Stage 8: prove that invalid, out-of-range or unsafe action requests are blocked even when the cognitive layer asks for them.

## 5. Engineering principles and non-goals

- Simulation before physical actuation; supervised hardware trials before autonomy.
- Safety controller is independent of BRAIN-OS and can always veto actions.
- Use typed interfaces and explicit units, coordinate frames, timestamps and confidence.
- Preserve reproducibility: fixed seeds, recorded inputs, deterministic tests where possible, versioned models and traceable decisions.
- Learn only from outcomes that have been checked; distinguish observation, inference, hypothesis and verified fact.
- No unrestricted self-modifying code or uncontrolled online learning on a physical robot.
- No claim of human-level intelligence, general autonomy or safe operation until demonstrated against defined benchmarks.
- Do not prematurely select a humanoid hardware platform. First establish simulation tasks and interface contracts, then choose hardware based on payload, degrees of freedom, sensing, safety, maintainability and budget.
- Weather forecasting, space research and other scientific domains remain possible specialist-engine integrations; humanoid robotics is now the primary target application, not a replacement for the general cognitive core.

## 6. Immediate next actions

1. Finish E004.1G abstraction-summary and cache correctness work; do not skip the outstanding stale-data and parity gates.
2. Keep E004.2 as the next implementation milestone, but design its event/state contracts so activation groups can later represent perception, memory, goals and motor skills.
3. Define E004.2 trace output: activation wave, group ID, input evidence, activation score, inhibition, selected outputs and termination reason.
4. Add a robotics-neutral action schema later (goal, parameters, coordinate frame, units, preconditions, timeout, cancellation and result); do not couple the activation engine to a specific robot.
5. Introduce simulation and ROS 2 only after the cognitive and spatial interfaces are testable independently.

## 7. Definition of success

BRAIN-OS becomes useful as a humanoid cognitive architecture when it can reliably understand a grounded instruction, construct a world model, plan a multi-step task, request safe robot actions, monitor the physical result, recover from unexpected outcomes and improve from verified experience. Each capability must be demonstrated in repeatable simulations and then, progressively, on supervised hardware.
