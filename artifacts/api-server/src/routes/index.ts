import { Router, type IRouter } from "express";
import healthRouter from "./health";
import estimatesRouter from "./estimates";
import operationsRouter from "./operations";
import staffRouter from "./staff";

const router: IRouter = Router();

router.use(healthRouter);
router.use(staffRouter);
router.use(estimatesRouter);
router.use(staffRouter);
router.use(operationsRouter);

export default router;
